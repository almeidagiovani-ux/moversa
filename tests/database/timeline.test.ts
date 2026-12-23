import { afterAll, beforeAll, expect, it } from "vitest";
import { connect, migrateDB } from "../../server/db/index.ts";
import { createApp } from "../../server/app.ts";
import { business } from "../../server/business.ts";
import { testUrl } from "../test-db.ts";
import type { Snapshot } from "../../shared/chat.ts";
import type { Entry } from "../../shared/timeline.ts";
import type { Sheet } from "../../shared/business.ts";
const db = connect(testUrl());
const sql = db.$client;
const crm = business(db);
const app = await createApp({
  db,
  keys: { TYPESAFE_API_KEY: "", TYPESAFE_MODEL: "", OPENROUTER_API_KEY: "", OPENROUTER_MODEL: "" },
});
beforeAll(() => migrateDB(db));
afterAll(async () => {
  await app.close();
  await sql.end();
});
const post = (url: string, payload: object) => app.inject({ method: "POST", url, payload });
const start = async () => {
  const msg = await post("/api/simulator/messages", {
    name: "Atendimento local",
    phone: "219" + crypto.randomUUID().replace(/\D/g, "").padEnd(8, "0").slice(-8),
    text: "Quero cotar um projeto em Santos. Tenho uma foto.",
    requestId: crypto.randomUUID(),
  });
  expect(msg.statusCode).toBe(201);
  const { contactId: id, id: messageId } = msg.json<{ contactId: string; id: number }>();
  const path = "/api/contacts/" + id;
  const events = async () => (await app.inject({ url: path + "/timeline" })).json<Entry[]>();
  const sheet = async () => (await app.inject({ url: path + "/sheet" })).json<Sheet>();
  const save = async () => {
    const report: Snapshot = {
      through: messageId,
      evidenceId: messageId,
      category: "orcamento",
      jev: "ok",
      openRouter: "ok",
      scores: { pedido: 0.83, intencao: 0.97, evidencia: 0.84 },
      needs: ["cidade"],
      observations: { arquivo: { status: "ok", valor: "foto", messageId } },
      brief: {
        resumo: "Projeto em Santos",
        orcamento: null,
        prazo: null,
        proximoPasso: "Confirmar o local",
        resposta: "Pode confirmar?",
        fluxo: {
          gatilho: "Solicitação da loja",
          acao: "Conferir projeto e foto",
          parada: "Aguardar parecer",
          requerArquivoRecebido: true,
        },
      },
    };
    await crm.saveAnalysis(
      id,
      report,
      [{ field: "intencao", category: "orcamento", messageId, value: "cotar" }],
      false,
    );
  };
  await save();
  const decide = (proposal: number, approved = true) =>
    post(path + "/automations", { proposal, approved });
  const confirm = async (key: string, value: string, extra: object = {}) =>
    post(path + "/qualification", {
      revision: (await sheet()).revision,
      key,
      value,
      messageId,
      ...extra,
    });
  return { id, path, messageId, events, decide, confirm, sheet, save };
};
it("bloqueia até a confirmação da cidade e do arquivo. Aprovar só acrescenta uma decisão humana", async () => {
  const { id, path, messageId, events, decide, confirm, sheet, save } = await start();
  const other = await start();
  const all = await events();
  expect(all.map((e) => e.kind)).toEqual([
    "automation",
    "draft",
    "plan",
    "qualification",
    "hocus",
    "client",
  ]);
  const proposal = all[0]!.id;
  expect(all[0]).toMatchObject({
    state: "bloqueada",
    reasons: ["Cidade", "Planta ou fotos"],
    messageId,
  });
  expect((await other.decide(proposal)).statusCode).toBe(404);
  expect((await decide(proposal)).statusCode).toBe(409);
  expect((await confirm("cidade", "Santos", { messageId: other.messageId })).statusCode).toBe(422);
  const agent = await post(path + "/messages", {
    requestId: crypto.randomUUID(),
    text: "Confirma Santos?",
  });
  expect((await confirm("cidade", "Santos", { messageId: agent.json().id })).statusCode).toBe(422);
  expect((await confirm("cidade", "Santos")).statusCode).toBe(200);
  expect((await confirm("arquivo", "foto")).statusCode).toBe(400);
  expect((await decide(proposal)).statusCode).toBe(409);
  expect((await confirm("arquivo", "foto", { fileChecked: true })).statusCode).toBe(200);
  const facts = [{ field: "intencao", messageId, category: "orcamento", value: "Cotação" }];
  expect(
    (await post(path + "/deals", { revision: (await sheet()).revision, facts })).statusCode,
  ).toBe(200);
  expect((await events()).find((e) => e.id === proposal)).toMatchObject({ state: "sugerida" });
  const snapshot = async () =>
    JSON.stringify([
      await sql`select xmin::text,* from contacts where id=${id}`,
      await sql`select xmin::text,* from messages where contact_id=${id} order by id`,
      await sql`select xmin::text,* from facts where contact_id=${id} order by id`,
      await sql`select xmin::text,* from deals where contact_id=${id} order by id`,
      await sql`select xmin::text,* from client_sheets where contact_id=${id}`,
    ]);
  const before = await snapshot();
  const history = () =>
    sql`select xmin::text,* from timeline_events where contact_id=${id} order by id`;
  const old = await history();
  expect(
    (await Promise.all([decide(proposal), decide(proposal)])).map((r) => r.statusCode).sort(),
  ).toEqual([200, 409]);
  expect(await snapshot()).toEqual(before);
  const after = await history();
  expect(after.slice(0, -1)).toEqual([...old]);
  expect(after.at(-1)).toMatchObject({
    kind: "decision",
    actor: "humano",
    payload: { proposal, approved: true },
  });
  expect((await events()).find((e) => e.id === proposal)?.state).toBe("aprovada");
  expect((await decide(proposal, false)).statusCode).toBe(409);
  await save();
  expect((await sheet()).qualification?.values.arquivo).toMatchObject({
    origin: "humano",
    status: "ok",
  });
  const latest = (await events())[0]!;
  expect(latest.state).toBe("sugerida");
  expect((await decide(latest.id, false)).statusCode).toBe(200);
  expect((await events()).find((e) => e.id === latest.id)?.state).toBe("descartada");
});
it("nem a API nem o PostgreSQL permitem reescrever a linha do tempo", async () => {
  const { events, path } = await start();
  const old = await events();
  for (const method of ["DELETE", "PATCH", "PUT"] as const)
    expect(
      (await app.inject({ method, url: path + "/timeline", payload: { kind: "human" } }))
        .statusCode,
    ).toBe(404);
  await expect(sql`update timeline_events set payload='{}' where false`).rejects.toThrow(
    /somente para inclusão/,
  );
  await expect(sql`delete from timeline_events where false`).rejects.toThrow(
    /somente para inclusão/,
  );
  expect(await events()).toEqual(old);
});
it("automação antiga sem decisão é superada sem alterar eventos anteriores", async () => {
  const { id, events, decide, confirm, save } = await start();
  await confirm("cidade", "Santos");
  await confirm("arquivo", "foto", { fileChecked: true });
  const oldProposal = (await events()).find((e) => e.kind === "automation")!;
  const history = () =>
    sql`select xmin::text,* from timeline_events where contact_id=${id} order by id`;
  const before = await history();
  await save();
  const after = await history();
  expect(after.slice(0, before.length)).toEqual([...before]);
  const proposals = (await events()).filter((e) => e.kind === "automation");
  expect(proposals[0]?.state).toBe("sugerida");
  expect(proposals.find((e) => e.id === oldProposal.id)?.state).toBe("superada");
  expect((await decide(oldProposal.id)).statusCode).toBe(409);
  expect((await decide(proposals[0]!.id)).statusCode).toBe(200);
});
