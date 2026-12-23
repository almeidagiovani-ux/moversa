import { items } from "../../shared/qualificacao.ts";
import { expect, it, vi } from "vitest";
import { connect, migrateDB } from "../../server/db/index.ts";
import { createApp } from "../../server/app.ts";
import { testUrl } from "../test-db.ts";
import type { Sheet } from "../../shared/business.ts";

it("na API três mensagens do cliente disparam um Hocus e um Pocus após 5 s, a resposta do agente nunca dispara", async () => {
  const db = connect(testUrl());
  await migrateDB(db);
  let hocus = 0,
    pocus = 0;
  const app = await createApp({
    db,
    keys: {
      TYPESAFE_API_KEY: "fake",
      TYPESAFE_MODEL: "fake",
      OPENROUTER_API_KEY: "fake",
      OPENROUTER_MODEL: "fake",
    },
    fetcher: async (url, init) => {
      if (String(url).includes("typesafe")) {
        hocus++;
        return Response.json({
          answers: {
            assunto: { type: "choice", choice: "orcamento", confidence: 1 },
            suficiente: { type: "noul", noul: 1 },
            evidencia: { type: "choice", choice: "fala1", confidence: 1 },
          },
        });
      }
      pocus++;
      const payload = JSON.parse(JSON.parse(String(init?.body)).messages[1].content);
      expect(payload.falas).toEqual([
        "Quero uma cotação",
        "Projeto de escritório",
        "Tenho R$ 7 mil",
      ]);
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                resumo: "Projeto",
                proximoPasso: "Conferir",
                resposta: "Obrigado",
                fluxo: null,
                qualificacao: Object.fromEntries(
                  items.map((key) => [key, { status: "faltando", valor: null, messageId: null }]),
                ),
                dependencias: [],
                mudancas: [{ campo: "investimento", valor: "R$ 7 mil", message_id: 3 }],
              }),
            },
          },
        ],
      });
    },
  });
  try {
    const phone = "479" + String(Date.now()).slice(-8);
    let route = "";
    for (const text of ["Quero uma cotação", "Projeto de escritório", "Tenho R$ 7 mil"]) {
      const res = await app.inject({
        method: "POST",
        url: "/api/simulator/messages",
        payload: { phone, name: "Teste de fila", text, requestId: crypto.randomUUID() },
      });
      expect(res.statusCode).toBe(201);
      route = "/api/contacts/" + res.json().contactId;
    }
    expect([hocus, pocus]).toEqual([0, 0]);
    const get = async () => (await app.inject({ url: route + "/sheet" })).json<Sheet>();
    await vi.waitFor(
      async () =>
        expect((await get()).facts.find((f) => f.field === "investimento")?.value).toBe("R$ 7 mil"),
      { timeout: 8500, interval: 180 },
    );
    const before = await get();
    expect([hocus, pocus]).toEqual([1, 1]);
    const reply = await app.inject({
      method: "POST",
      url: route + "/messages",
      payload: { text: "Podemos revisar?", requestId: crypto.randomUUID() },
    });
    expect(reply.statusCode).toBe(201);
    await new Promise((resolve) => setTimeout(resolve, 5300));
    expect([hocus, pocus]).toEqual([1, 1]);
    expect(await get()).toEqual(before);
  } finally {
    await app.close();
    await db.$client.end();
  }
}, 20000);
