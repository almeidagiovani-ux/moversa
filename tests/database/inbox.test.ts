import { beforeAll, afterAll, it, expect } from "vitest";
import { createApp } from "../../server/app.ts";
import { connect, migrateDB } from "../../server/db/index.ts";
import { testUrl } from "../test-db.ts";
import type { Contact, Message } from "../../shared/chat.ts";

const db = connect(testUrl());
const keys = {
  TYPESAFE_API_KEY: "",
  TYPESAFE_MODEL: "",
  OPENROUTER_API_KEY: "",
  OPENROUTER_MODEL: "",
};
const app = await createApp({ db, keys });
beforeAll(async () => {
  await migrateDB(db);
  await migrateDB(db);
});
afterAll(async () => {
  await app.close();
  await db.$client.end();
});

function message() {
  return {
    name: "Pessoa de teste",
    phone: "199" + String(Math.random()).slice(2, 10).padEnd(8, "0"),
    requestId: crypto.randomUUID(),
    text: "Quero um projeto.",
  };
}
const send = (payload: object) =>
  app.inject({ method: "POST", url: "/api/simulator/messages", payload });
const path = (id: string) => "/api/contacts/" + id;
const history = async (id: string) => (await app.inject(path(id) + "/messages")).json<Message[]>();
const contact = async (id: string) =>
  (await app.inject("/api/contacts")).json<Contact[]>().find((row) => row.id === id)!;
const post = (url: string, payload: object) => app.inject({ method: "POST", url, payload });
it("serializa oito reentregas simultâneas pelo mesmo telefone", async () => {
  const input = message();
  const result = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      send({ ...input, phone: (i % 2 ? "+55 " : "") + input.phone }),
    ),
  );
  expect(result.filter((r) => r.statusCode === 201)).toHaveLength(1);
  expect(result.filter((r) => r.statusCode === 200)).toHaveLength(7);
  const { contactId } = result[0]!.json();
  expect(await history(contactId)).toHaveLength(1);
  expect((await send({ ...input, text: "Alteração" })).statusCode).toBe(409);
  const other = message();
  expect((await send({ ...other, requestId: input.requestId })).statusCode).toBe(409);
  expect(
    (await app.inject("/api/contacts"))
      .json<Contact[]>()
      .some((c) => c.phone === "+55" + other.phone),
  ).toBe(false);
});
it("preserva textos concorrentes distintos, controla a leitura e separa as conversas", async () => {
  const one = message();
  const { contactId: id, id: first } = (await send(one)).json();
  const before = await contact(id);
  const second = (
    await send({ ...one, requestId: crypto.randomUUID(), text: "Tem planta." })
  ).json();
  const { id: foreign } = (await send(message())).json();
  expect((await post(path(id) + "/read", { through: foreign })).statusCode).toBe(404);
  await post(path(id) + "/read", { through: first });
  expect(await contact(id)).toMatchObject({ unread: 1, waitingSince: before.waitingSince });
  await post(path(id) + "/read", { through: second.id });
  await post(path(id) + "/read", { through: first });
  expect((await contact(id)).unread).toBe(0);
  await Promise.all(
    ["A", "B", "C"].map((text) => send({ ...one, requestId: crypto.randomUUID(), text })),
  );
  const thread = await history(id);
  expect(thread).toHaveLength(5);
  expect(thread.map((r) => r.id)).toEqual(thread.map((r) => r.id).sort((a, b) => a - b));
  expect((await contact(id)).unread).toBe(3);
});
it("responder limpa a espera, fechar e reenviar a mesma mensagem não reabre, nova fala reabre", async () => {
  const one = message();
  const { contactId: id } = (await send(one)).json();
  const url = path(id);
  const status = (status: string) =>
    app.inject({ method: "PATCH", url: url + "/status", payload: { status } });
  expect((await status("inventado")).statusCode).toBe(400);
  await status("serving");
  await post(url + "/messages", { text: "Olá!", requestId: crypto.randomUUID() });
  expect(await contact(id)).toMatchObject({ status: "serving", waitingSince: null });
  expect((await history(id))[1]).toMatchObject({ side: "agent", text: "Olá!" });
  await status("closed");
  await send(one);
  expect((await contact(id)).status).toBe("closed");
  await send({ ...one, requestId: crypto.randomUUID() });
  expect(await contact(id)).toMatchObject({ status: "new", waitingSince: expect.any(String) });
});
it("bloqueia origens externas, entrada vazia ou forjada e análise sem contato", async () => {
  for (const test of [
    { text: " " },
    { phone: "123" },
    { name: "" },
    { side: "agent" },
    { text: "x".repeat(2001) },
  ])
    expect((await send({ ...message(), ...test })).statusCode).toBe(400);
  expect(
    (await app.inject({ url: "/api/contacts", headers: { origin: "https://example.org" } }))
      .statusCode,
  ).toBe(403);
  expect((await post(path(crypto.randomUUID()) + "/analysis", {})).statusCode).toBe(404);
});
it("a análise não escreve na conversa e tem limite de chamadas", async () => {
  const { contactId, id } = (await send(message())).json();
  const url = path(contactId) + "/analysis";
  const response = await post(url, {});
  expect(response.json()).toMatchObject({ through: id, jev: "missing", openRouter: "missing" });
  for (let i = 0; i < 5; i++) await post(url, {});
  expect((await post(url, {})).statusCode).toBe(429);
  expect(await history(contactId)).toHaveLength(1);
});
