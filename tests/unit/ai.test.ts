import { describe, it, expect } from "vitest";
import { analyze as run, excerpt } from "../../server/ai/analyze.ts";

const sources = (lines: string[]) => lines.map((text, index) => ({ id: 101 + index * 4, text }));
const analyze = (lines: string[], ...args: [typeof keys, Parameters<typeof run>[2]]) =>
  run(sources(lines), ...args);
const keys = {
  TYPESAFE_API_KEY: "test",
  TYPESAFE_MODEL: "test",
  OPENROUTER_API_KEY: "test",
  OPENROUTER_MODEL: "test",
};
const jev = {
  answers: {
    assunto: { type: "choice", choice: "orcamento", confidence: 0.9 },
    suficiente: { type: "noul", noul: 0.9 },
    evidencia: { type: "choice", choice: "fala1", confidence: 0.95 },
  },
};
const brief = {
  resumo: "Cozinha",
  orcamento: "R$ 25 mil",
  prazo: "amanhã",
  proximoPasso: "Pedir planta",
  resposta: "Pode enviar a planta?",
  fluxo: {
    requerArquivoRecebido: false,
    gatilho: "Receber planta",
    acao: "Pedir análise ao projetista",
    parada: "Medidas pendentes",
  },
};
const completion = { choices: [{ message: { content: JSON.stringify(brief) } }] };
describe("Análise do pedido", () => {
  it("não exige recebimento da planta quando a tarefa é solicitá-la", async () => {
    const draft = {
      ...brief,
      fluxo: {
        ...brief.fluxo,
        gatilho: "Pedido de orçamento",
        acao: "Solicitar envio da planta para análise",
      },
    };
    const result = await analyze(["Tenho a planta e quero orçamento."], keys, async (url) =>
      Response.json(
        String(url).includes("typesafe")
          ? jev
          : { choices: [{ message: { content: JSON.stringify(draft) } }] },
      ),
    );
    expect(result.brief?.fluxo?.gatilho).toBe("Pedido de orçamento");
  });
  it("mantém duas evidências complementares sem aceitar uma opção inventada", async () => {
    const two = {
      answers: {
        ...jev.answers,
        evidencia: {
          type: "choice",
          choice: "fala1",
          confidence: 0.35,
          probabilities: { fala1: 0.55, fala2: 0.44, nenhuma: 0.01 },
        },
      },
    };
    const result = await analyze(["Quero orçar", "Até R$ 25 mil"], keys, async (url) =>
      Response.json(String(url).includes("typesafe") ? two : completion),
    );
    expect(result).toMatchObject({ evidenceId: 101, supportingId: 105 });
    two.answers.evidencia.choice = "fala9";
    const invalid = await analyze(["Quero orçar", "Até R$ 25 mil"], keys, async (url) =>
      Response.json(String(url).includes("typesafe") ? two : completion),
    );
    expect(invalid.jev).toBe("review");
    expect(invalid.brief?.fluxo).toBeNull();
  });
  it("substitui o orçamento antigo se o cliente corrigiu o limite explicitamente", async () => {
    const result = await analyze(
      ["Até R$ 25 mil.", "Corrigindo, agora só R$ 6 mil."],
      keys,
      async (url) => Response.json(String(url).includes("typesafe") ? jev : completion),
    );
    expect(result.brief?.orcamento).toBe("R$ 6 mil");
  });
  it("não trata a existência da planta como confirmação de recebimento", async () => {
    const result = await analyze(["Tenho a planta e quero orçamento."], keys, async (url, init) => {
      if (String(url).includes("typesafe")) return Response.json(jev);
      const prompt = JSON.parse(String(init?.body)).messages[1].content;
      expect(JSON.parse(prompt)).toMatchObject({
        assunto: "Orçamento",
        evidencia: "Tenho a planta e quero orçamento.",
      });
      const draft = {
        ...brief,
        fluxo: {
          ...brief.fluxo,
          gatilho: "Ao receber o pedido",
          acao: "Encaminhar a planta ao projetista",
          requerArquivoRecebido: true,
        },
      };
      return Response.json({ choices: [{ message: { content: JSON.stringify(draft) } }] });
    });
    expect(result.brief?.fluxo?.gatilho).toMatch(/confirmar que recebeu/);
  });
  it("só envia falas recentes e oculta identificadores evidentes", () => {
    const text = excerpt(
      sources([
        "antigo",
        ...Array(7).fill("oi"),
        "teste@example.org +55 (19) 90000-0000 https://example.org/loja",
      ]),
    )
      .map((m) => m.text)
      .join("\n");
    expect(text).not.toMatch(/antigo|example|90000/);
    expect(excerpt(sources(["x".repeat(4000)]))[0]?.text).toHaveLength(3500);
  });
  it("conserva evidência literal e remove um prazo inventado", async () => {
    const result = await analyze(["Meu limite é R$ 25 mil."], keys, async (url) =>
      Response.json(String(url).includes("typesafe") ? jev : completion),
    );
    expect(result.category).toBe("orcamento");
    expect(result.evidenceId).toBe(101);
    expect(result.budgetId).toBe(101);
    expect(result.brief).toEqual({ ...brief, prazo: null });
  });
  it("não propaga classificação incerta", async () => {
    const result = await analyze(["oi"], keys, async (url) =>
      Response.json(
        String(url).includes("typesafe")
          ? { answers: { ...jev.answers, suficiente: { type: "noul", noul: 0.1 } } }
          : completion,
      ),
    );
    expect(result).toMatchObject({ category: null, jev: "review", openRouter: "ok" });
    expect(result.brief?.fluxo).toBeNull();
  });
  it("recupera o resumo se o classificador falhar", async () => {
    const result = await analyze(["oi"], keys, async (url) =>
      String(url).includes("typesafe")
        ? new Response("", { status: 429 })
        : Response.json(completion),
    );
    expect(result).toMatchObject({ jev: "unavailable", openRouter: "ok" });
  });
  it("descarta respostas inválidas e evita expor a falha", async () => {
    const result = await analyze(["oi"], keys, async (url) => {
      if (String(url).includes("typesafe")) throw new Error("privado");
      return Response.json({ choices: [{ message: { content: "{}" } }] });
    });
    expect(result).toEqual({
      category: null,
      evidenceId: null,
      brief: null,
      jev: "unavailable",
      openRouter: "unavailable",
    });
  });
  it("sem configuração, nunca usa a rede", async () => {
    let calls = 0;
    const result = await analyze(
      ["oi"],
      { ...keys, TYPESAFE_API_KEY: "", OPENROUTER_API_KEY: "" },
      async () => {
        calls++;
        throw new Error();
      },
    );
    expect(calls).toBe(0);
    expect(result).toMatchObject({ jev: "missing", openRouter: "missing" });
  });
});
