import { beforeAll, afterAll, expect, it, vi } from "vitest";
import { connect, migrateDB } from "../../server/db/index.ts";
import { createApp } from "../../server/app.ts";
import { business } from "../../server/business.ts";
import { testUrl } from "../test-db.ts";
import { scenarios } from "../../web/scenarios.ts";
import type { Sheet, Citation, Deal } from "../../shared/business.ts";
import type { Snapshot } from "../../shared/chat.ts";
const db = connect(testUrl());
const offline = {
  TYPESAFE_API_KEY: "",
  TYPESAFE_MODEL: "",
  OPENROUTER_API_KEY: "",
  OPENROUTER_MODEL: "",
};
const fetcher = vi.fn(async () => {
  throw new Error("Rede proibida");
});
const app = await createApp({ db, keys: offline, fetcher });
const crm = business(db);
beforeAll(() => migrateDB(db));
afterAll(async () => {
  await app.close();
  await db.$client.end();
});
const newUser = () => ({
  phone:
    "319" +
    String(crypto.getRandomValues(new Uint32Array(1))[0]!)
      .padStart(8, "0")
      .slice(-8),
  name: "Contato fictício",
});
const send = async (user: ReturnType<typeof newUser>, text: string) => {
  const res = await app.inject({
    method: "POST",
    url: "/api/simulator/messages",
    payload: { ...user, text, requestId: crypto.randomUUID() },
  });
  expect(res.statusCode).toBe(201);
  return res.json<{ contactId: string; id: number }>();
};
const base = (id: string) => "/api/contacts/" + id;
const sheet = async (id: string) => (await app.inject({ url: base(id) + "/sheet" })).json<Sheet>();
const cards = async (id: string) =>
  (await app.inject({ url: "/api/deals" })).json<Deal[]>().filter((d) => d.contactId === id);
const post = (url: string, payload: object, method: "PATCH" | "POST" = "POST") =>
  app.inject({ url, payload, method });
const demo = scenarios.find((s) => s.room === "Lavanderia")!;
it("o servidor calcula pendências, tempo e investimento sem estimar", async () => {
  const { contactId: id, id: messageId } = await send(
    newUser(),
    "Orçamento de armário, limite R$ 12,5 mil",
  );
  const facts = [
    manual(messageId),
    { field: "investimento" as const, value: "R$ 12,5 mil", messageId },
  ];
  expect(
    (await post(base(id) + "/sheet", { revision: (await sheet(id)).revision, facts })).statusCode,
  ).toBe(200);
  const response = await post(base(id) + "/deals", {
    revision: (await sheet(id)).revision,
    facts,
  });
  expect(response.statusCode).toBe(200);
  await db.$client`update messages set created_at = now() - interval '5 days 1 hour' where id = ${messageId}`;
  const [deal] = await cards(id);
  expect(deal!.investmentAmount).toBe(12500);
  expect(deal!.coldDays).toBe(5);
  expect(deal!.missingItems.length).toBeGreaterThan(0);
  expect(deal!.followUp).toContain("Orçamento");
  await db.$client`update client_sheets set qualification=null where contact_id=${id}`;
  const recovered = (await cards(id))[0]!;
  const display = await sheet(id);
  expect(recovered.qualification).toEqual(display.qualification);
  expect(recovered.qualification?.values.investimento.status).toBe("ok");
  expect(recovered.missingItems.length).toBeGreaterThan(0);
  expect(
    (await db.$client`select qualification from client_sheets where contact_id=${id}`)[0]!
      .qualification,
  ).toBeNull();
});
const manual = (messageId: number): Citation => ({
  field: "intencao",
  value: "Orçamento",
  category: "orcamento",
  messageId,
});
it("sem chaves a ficha avança de R$ 8 mil para R$ 6 mil com versões, sem chamadas externas ou negócio automático", async () => {
  const u = newUser();
  const first = await send(u, demo.opening);
  const id = first.contactId;
  const before = await sheet(id);
  expect(before.report?.recorded).toBe(true);
  expect(before.facts.find((f) => f.field === "investimento")?.value).toBe("R$ 8 mil");
  await post(base(id) + "/messages", { requestId: crypto.randomUUID(), text: "Pode detalhar?" });
  expect(await sheet(id)).toEqual(before);
  const second = await send(u, demo.followUp);
  const latest = await sheet(id);
  const rows = latest.facts.filter((f) => f.field === "investimento");
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({ value: "R$ 6 mil", state: "current", messageId: second.id });
  expect(rows[1]).toMatchObject({
    value: "R$ 8 mil",
    state: "previous",
    supersededBy: rows[0]!.id,
    messageId: first.id,
  });
  expect(await cards(id)).toHaveLength(0);
  expect(fetcher).not.toHaveBeenCalled();
});
it.each(["Banheiro", "Escritório"])(
  "%s não vira Lead nem com intenção adulterada na requisição",
  async (room) => {
    const s = scenarios.find((v) => v.room === room)!;
    const { contactId: id, id: m } = await send(newUser(), s.opening);
    const current = await sheet(id);
    expect(current.report?.category).toBe(room === "Banheiro" ? "pos_venda" : "andamento");
    for (const route of ["sheet", "deals"]) {
      expect(
        (await post(base(id) + "/" + route, { revision: current.revision, facts: [manual(m)] }))
          .statusCode,
      ).toBe(422);
    }
    expect(await cards(id)).toHaveLength(0);
  },
);
it("campo editado gera apenas sugestão e descartar continua valendo ao reanalisar", async () => {
  const u = newUser();
  const { contactId: id, id: m } = await send(u, demo.opening);
  const value = "Até oito mil";
  expect(
    (
      await post(base(id) + "/sheet", {
        revision: (await sheet(id)).revision,
        facts: [{ field: "investimento", value, messageId: m }],
      })
    ).statusCode,
  ).toBe(200);
  await send(u, demo.followUp);
  const facts = (await sheet(id)).facts.filter((f) => f.field === "investimento");
  expect(facts[0]).toMatchObject({ state: "pending", value: "R$ 6 mil" });
  expect(facts[1]).toMatchObject({ state: "current", origin: "humano", value });
  await post(base(id) + "/suggestions", { factId: facts[0]!.id, accept: false });
  await post(base(id) + "/analysis", { reset: true });
  const after = await sheet(id);
  expect(after.facts.find((f) => f.state === "current" && f.field === "investimento")?.value).toBe(
    value,
  );
  expect(after.facts.some((f) => f.state === "pending" && f.field === "investimento")).toBe(false);
});
it("criação concorrente, sugestão e análise preservam o negócio até a confirmação humana", async () => {
  const u = newUser();
  const { contactId: id, id: m } = await send(u, demo.opening);
  const input = { revision: (await sheet(id)).revision, facts: [manual(m)] };
  const created = await Promise.all([
    post(base(id) + "/deals", input),
    post(base(id) + "/deals", input),
  ]);
  expect(created.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  const [deal] = await cards(id);
  const raw = () => db.$client`select xmin::text as version,* from deals where contact_id=${id}`;
  const original = await raw();
  await send(u, demo.followUp);
  const reset = await post(base(id) + "/analysis", { reset: true });
  expect(reset.statusCode).toBe(200);
  expect(await raw()).toEqual(original);
  const [same] = await cards(id);
  expect(same!.stage).toBe("Lead");
  expect(same!.facts).toEqual(deal!.facts);
  const suggestion = same!.pending.find((f) => f.field === "investimento")!;
  expect(suggestion.value).toBe("R$ 6 mil");
  const accept = () => post(base(id) + "/suggestions", { factId: suggestion.id, accept: true });
  expect((await accept()).statusCode).toBe(200);
  expect((await accept()).statusCode).toBe(409);
  expect((await cards(id))[0]!.facts.find((f) => f.field === "investimento")?.value).toBe(
    "R$ 6 mil",
  );
  expect(fetcher).not.toHaveBeenCalled();
});
it("recusa valor inventado, mensagem de outro contato e mensagem do atendente", async () => {
  const client = await send(newUser(), "Texto de origem");
  const id = client.contactId;
  const other = await send(newUser(), "Fala de outro contato");
  const agent = (
    await post(base(id) + "/messages", { text: "Texto da equipe", requestId: crypto.randomUUID() })
  ).json();
  const snapshot: Snapshot = {
    evidenceId: null,
    category: null,
    jev: "review",
    openRouter: "ok",
    brief: null,
    through: agent.id,
  };
  await crm.saveAnalysis(
    id,
    snapshot,
    [
      { field: "resumo", value: "inventado", messageId: client.id },
      { field: "prazo", value: "Texto da equipe", messageId: agent.id },
      { field: "investimento", value: "Fala de outro contato", messageId: other.id },
    ],
    false,
  );
  expect((await sheet(id)).facts).toHaveLength(0);
  expect(
    (await post(base(id) + "/deals", { revision: 1, facts: [manual(other.id)] })).statusCode,
  ).toBe(422);
});
it("fechar conversa não fecha negócio, perder exige motivo e não muda o atendimento", async () => {
  const { contactId: id, id: m } = await send(newUser(), "Solicito cotação");
  expect((await post(base(id) + "/deals", { revision: 0, facts: [manual(m)] })).statusCode).toBe(
    422,
  );
  const confirm = await post(base(id) + "/sheet", { revision: 0, facts: [manual(m)] });
  const created = await post(base(id) + "/deals", {
    revision: confirm.json().revision,
    facts: [manual(m)],
  });
  const deal = created.json().dealId;
  await post(base(id) + "/status", { status: "closed" }, "PATCH");
  expect((await cards(id))[0]?.stage).toBe("Lead");
  await post(base(id) + "/status", { status: "serving" }, "PATCH");
  const lose = (params: object) =>
    post("/api/deals/" + deal, { stage: "Perdido", from: "Lead", ...params }, "PATCH");
  for (const invalid of [
    {},
    { reason: "Outro" },
    { reason: "Outro", detail: "  " },
    { reason: "inválido" },
  ])
    expect((await lose(invalid)).statusCode).toBe(400);
  expect((await lose({ reason: "Preço" })).statusCode).toBe(200);
  expect((await lose({ reason: "Prazo" })).statusCode).toBe(409);
  expect((await cards(id))[0]).toMatchObject({ stage: "Perdido", lostReason: "Preço" });
  expect((await db.$client`select status from contacts where id=${id}`)[0]!.status).toBe("serving");
});
it.each(["Ganho", "Perdido"] as const)(
  "reabre negócio %s na etapa anterior e bloqueia conflito",
  async (finalStage) => {
    const { contactId: id, id: m } = await send(newUser(), "Solicito cotação");
    const confirm = await post(base(id) + "/sheet", { revision: 0, facts: [manual(m)] });
    const created = await post(base(id) + "/deals", {
      revision: confirm.json().revision,
      facts: [manual(m)],
    });
    const deal = created.json().dealId;
    expect(
      (await post(`/api/deals/${deal}`, { stage: "Proposta", from: "Lead" }, "PATCH")).statusCode,
    ).toBe(200);
    expect(
      (
        await post(
          `/api/deals/${deal}`,
          {
            stage: finalStage,
            from: "Proposta",
            ...(finalStage === "Perdido" ? { reason: "Preço" } : {}),
          },
          "PATCH",
        )
      ).statusCode,
    ).toBe(200);
    expect((await post(`/api/deals/${deal}/reopen`, {})).json().stage).toBe("Proposta");
    expect((await cards(id)).find((item) => item.id === deal)).toMatchObject({
      stage: "Proposta",
      lostReason: null,
    });
    const events = (await app.inject({ url: base(id) + "/timeline" })).json<
      Array<{ kind: string; payload: { title?: string } }>
    >();
    expect(events.some((e) => e.kind === "human" && e.payload.title === "Negócio reaberto")).toBe(
      true,
    );
    expect(
      (
        await post(
          `/api/deals/${deal}`,
          {
            stage: finalStage,
            from: "Proposta",
            ...(finalStage === "Perdido" ? { reason: "Preço" } : {}),
          },
          "PATCH",
        )
      ).statusCode,
    ).toBe(200);
    const another = await post(base(id) + "/deals", {
      revision: (await sheet(id)).revision,
      facts: [manual(m)],
    });
    expect(another.statusCode).toBe(200);
    expect((await post(`/api/deals/${deal}/reopen`, {})).statusCode).toBe(409);
  },
);
