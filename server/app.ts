import Fastify from "fastify";
import rateLimit from "@fastify/rate-limit";
import serveStatic from "@fastify/static";
import { Server } from "socket.io";
import { z } from "zod";
import { contactPath, incoming, outgoing, markRead, statusChange } from "../shared/chat.ts";
import { confirmationSchema } from "../shared/qualificacao.ts";
import { business } from "./business.ts";
import { analysisQueue } from "./analysis.ts";
import { editSchema, stageSchema } from "../shared/business.ts";
import { type Keys } from "./ai/analyze.ts";
import { inbox, InboxError } from "./inbox.ts";
import type { Database } from "./db/index.ts";
import type { RequestBackend } from "./ai/client.ts";

type Options = { db: Database; keys: Keys; assets?: string; fetcher?: RequestBackend };
function allowed(host?: string, origin?: string) {
  if (!host || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return false;
  return !origin || origin === "http://" + host;
}

export async function createApp({ db, keys, assets, fetcher }: Options) {
  const app = Fastify({ logger: false, bodyLimit: 16_384 });
  const store = inbox(db);
  const io = new Server(app.server, {
    serveClient: false,
    allowRequest: (req, done) => done(null, allowed(req.headers.host, req.headers.origin)),
  });
  const notify = () => io.emit("updated");
  const crm = business(db);
  const analysis = analysisQueue(db, keys, notify, fetcher);
  app.addHook("preClose", async () => {
    await analysis.close();
    io.disconnectSockets(true);
    io.engine.close();
  });
  app.addHook("onRequest", async (req, reply) => {
    if (!allowed(req.headers.host, req.headers.origin)) {
      return reply.code(403).send({ error: "Use o endereço local do Moversa." });
    }
    if (req.url.startsWith("/api/")) {
      reply.header("cache-control", "no-store");
      if (
        !["GET", "HEAD"].includes(req.method) &&
        req.headers["content-type"]?.split(";")[0] !== "application/json"
      ) {
        return reply.code(415).send({ error: "Envie um corpo JSON." });
      }
    }
  });
  app.setErrorHandler((err, _, reply) => {
    if (err instanceof InboxError) return reply.code(err.status).send({ error: err.message });
    if (err instanceof z.ZodError)
      return reply.code(400).send({ error: "Confira os dados da solicitação." });
    const status = Number((err as { statusCode?: number })?.statusCode);
    if (status === 429)
      return reply
        .code(429)
        .send({ error: "Muitas análises seguidas. Tente novamente em um minuto." });
    if (status >= 400 && status < 500)
      return reply.code(status).send({ error: "Solicitação inválida." });
    return reply.code(500).send({ error: "Não foi possível concluir. Tente novamente." });
  });
  await app.register(rateLimit, { global: false });
  app.get("/api/contacts", () => store.list());
  app.get("/api/assistant", async () => ({
    jev: Boolean(keys.TYPESAFE_API_KEY),
    openRouter: Boolean(keys.OPENROUTER_API_KEY),
  }));
  app.get("/api/contacts/:id/messages", (req) => store.history(contactPath.parse(req.params).id));
  app.post("/api/simulator/messages", async (req, reply) => {
    const item = await store.deliver({ side: "client", ...incoming.parse(req.body) });
    if (!item.duplicate) {
      notify();
      await analysis.received(item.contactId).catch(() => {
        /* O recebimento já foi confirmado no banco. */
      });
    }
    return reply.code(item.duplicate ? 200 : 201).send(item);
  });
  app.post("/api/contacts/:id/messages", async (req, reply) => {
    const item = await store.deliver({
      side: "agent",
      contactId: contactPath.parse(req.params).id,
      ...outgoing.parse(req.body),
    });
    if (!item.duplicate) notify();
    return reply.code(item.duplicate ? 200 : 201).send(item);
  });
  app.patch("/api/contacts/:id/status", async (req) => {
    const { status } = statusChange.parse(req.body);
    await store.changeStatus(contactPath.parse(req.params).id, status);
    notify();
    return { status };
  });
  app.post("/api/contacts/:id/read", async (req) => {
    const changed = await store.read(
      contactPath.parse(req.params).id,
      markRead.parse(req.body).through,
    );
    if (changed) notify();
    return { changed };
  });
  app.get("/api/contacts/:id/timeline", (req) => crm.events(contactPath.parse(req.params).id));
  app.post("/api/contacts/:id/qualification", async (req) => {
    const saved = await crm.confirm(
      contactPath.parse(req.params).id,
      confirmationSchema.parse(req.body),
    );
    notify();
    return saved;
  });
  app.post("/api/contacts/:id/automations", async (req) => {
    const { proposal, approved } = z
      .strictObject({ proposal: z.number().int().positive(), approved: z.boolean() })
      .parse(req.body);
    await crm.review(contactPath.parse(req.params).id, proposal, approved);
    notify();
    return { recorded: true };
  });
  app.get("/api/deals", () => crm.board());
  app.get("/api/contacts/:id/sheet", async (req) => {
    const id = contactPath.parse(req.params).id;
    return { ...(await crm.sheet(id)), ...analysis.status(id) };
  });
  for (const action of ["sheet", "deals"]) {
    app.post("/api/contacts/:id/" + action, async (req) => {
      const result = await crm.manual(
        contactPath.parse(req.params).id,
        editSchema.parse(req.body),
        action === "deals",
      );
      notify();
      return result;
    });
  }
  app.patch("/api/deals/:id", async (req) => {
    const result = await crm.move(contactPath.parse(req.params).id, stageSchema.parse(req.body));
    notify();
    return result;
  });
  app.post("/api/deals/:id/reopen", async (req) => {
    const result = await crm.reopen(contactPath.parse(req.params).id);
    notify();
    return result;
  });
  app.post("/api/contacts/:id/suggestions", async (req) => {
    const { factId, accept } = z
      .strictObject({ factId: z.number().int().positive(), accept: z.boolean() })
      .parse(req.body);
    const result = await crm.decide(contactPath.parse(req.params).id, factId, accept);
    notify();
    return result;
  });
  app.post(
    "/api/contacts/:id/analysis",
    { config: { rateLimit: { max: 6, timeWindow: "1 minute" } } },
    async (req) => {
      const { reset } = z.strictObject({ reset: z.boolean().optional() }).parse(req.body);
      return analysis.run(contactPath.parse(req.params).id, reset);
    },
  );
  if (assets) {
    await app.register(serveStatic, { root: assets });
    app.get("/simulador", (_, reply) => reply.sendFile("index.html"));
  }
  return app;
}
