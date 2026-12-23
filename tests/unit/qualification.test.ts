import { it, expect } from "vitest";
import { z } from "zod";
import { evaluate } from "../../server/timeline.ts";
import { bands, standard, items, type Observations } from "../../shared/qualificacao.ts";
import { updateSchema } from "../../server/ai/openrouter.ts";
import { classify } from "../../server/ai/jev.ts";

const first = {
  id: 39,
  text: "Olá, boa tarde. Tudo bom?\nGostaria de uma orçamento para um balcão para minha loja, ele precisa ter 10 mts de cumprimento, 1 mt de largura e 0,80 mts de altura. Quanto fica pra fazer com madeira rústica?",
};
const second = { id: 42, text: "Sim, 4 portas, 4 gavetas e 5 prateleiras internas" };
const ok = (valor: string, messageId = 39) => ({ valor, messageId, status: "ok" as const });
const observations: Observations = {
  ambiente: ok("loja"),
  medidas: ok("10 mts de cumprimento, 1 mt de largura e 0,80 mts de altura"),
  material: ok("madeira rústica"),
};
it("balcão sem divisão interna dá 3 de 9 e a segunda fala literal completa 4 de 9", () => {
  const before = evaluate(null, observations, [first], {}, "orcamento");
  expect(before).toMatchObject({ count: 3, total: 9, percent: 33 });
  expect(before.values.configuracao.status).toBe("faltando");
  const after = evaluate(
    before,
    { configuracao: ok(second.text.slice(5), 42) },
    [first, second],
    {},
    "orcamento",
  );
  expect(after).toMatchObject({
    count: 4,
    total: 9,
    percent: 44,
    change: 11,
    changed: ["configuracao"],
  });
  expect(items.filter((k) => after.values[k].status === "ok")).toEqual([
    "ambiente",
    "medidas",
    "configuracao",
    "material",
  ]);
  expect(after.values.configuracao.messageId).toBe(second.id);
});
it("o nome do móvel sozinho não comprova a divisão interna mesmo se a IA o marcar como válido", () => {
  const q = evaluate(
    null,
    { ...observations, configuracao: ok("balcão") },
    [first],
    {},
    "orcamento",
  );
  expect(q.count).toBe(3);
  expect(q.values.configuracao.status).toBe("incerto");
});
it("Medição exclui as medidas mesmo se já citadas e respeita as duas perguntas aprovadas", () => {
  expect(evaluate(null, observations, [first], {}, "medicao")).toMatchObject({
    count: 2,
    total: 8,
    percent: 25,
    visit: true,
  });
  expect(standard.medidas[1]).toBe(
    "Você tem as medidas aproximadas do espaço? Se não tiver, a gente agenda uma medição.",
  );
  expect(standard.decisor[1]).toBe("Mais alguém vai participar da escolha do projeto?");
});
it("origem ausente, valor inexistente e arquivo não conferido ficam incertos, sem pontos", () => {
  const q = evaluate(
    null,
    { ambiente: ok("cozinha"), material: ok("madeira", 4), arquivo: ok("loja") },
    [first],
    {},
    "orcamento",
  );
  expect(q.count).toBe(0);
  for (const k of ["ambiente", "material", "arquivo"] as const)
    expect(q.values[k]).toMatchObject({ status: "incerto", reason: expect.any(String) });
  const manual = evaluate(
    q,
    {},
    [first],
    { ambiente: { ...ok("Loja comercial"), origin: "humano" } },
    "orcamento",
  );
  const reset = evaluate(manual, observations, [first], {}, "orcamento", true);
  expect(reset.values.ambiente).toEqual(manual.values.ambiente);
  expect(reset.count).toBe(3);
});
it("o contrato fechado pede os nove itens e nenhum percentual", () => {
  const json = z.toJSONSchema(updateSchema);
  expect(json.additionalProperties).toBe(false);
  expect(Object.keys(updateSchema.shape.qualificacao.shape)).toEqual(items);
  expect(items).toHaveLength(9);
  expect(JSON.stringify(json)).not.toMatch(/percent|porcent|pontuacao/i);
});
it("faixas com texto branco AA e intervalos sem lacunas", () => {
  const band = (n: number) => bands.find((b) => b.min <= n)!.label;
  expect([0, 39, 40, 79, 80, 100].map(band)).toEqual([
    "Inicial",
    "Inicial",
    "Em qualificação",
    "Em qualificação",
    "Pronto para proposta",
    "Pronto para proposta",
  ]);
  for (const b of bands) {
    const rgb = b.color
      .slice(1)
      .match(/../g)!
      .map((h) => parseInt(h, 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    const l = rgb[0]! * 0.2126 + rgb[1]! * 0.7152 + rgb[2]! * 0.0722;
    expect(1.05 / (l + 0.05)).toBeGreaterThanOrEqual(4.5);
  }
});
it.each([
  [0.75, 0.65, 0.5, "orcamento"],
  [0.74, 0.65, 0.5, null],
  [0.75, 0.64, 0.5, null],
  [0.75, 0.65, 0.49, null],
] as const)(
  "os três limiares controlam o veredito %s %s %s",
  async (pedido, intencao, evidencia, result) => {
    const report = await classify(
      ["Quero um orçamento", "Com acabamento claro"],
      "teste",
      "teste",
      async () =>
        Response.json({
          answers: {
            suficiente: { type: "noul", noul: pedido },
            assunto: { type: "choice", choice: "orcamento", confidence: intencao },
            evidencia: {
              type: "choice",
              choice: "fala1",
              confidence: evidencia,
              probabilities: { fala1: evidencia, fala2: 1 - evidencia },
            },
          },
        }),
    );
    expect(report.scores).toEqual({ pedido, intencao, evidencia });
    expect(report.category).toBe(result);
    expect(report.supportingIndex).toBe(1);
  },
);
