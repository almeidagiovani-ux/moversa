import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { analyze, excerpt } from "../../server/ai/analyze.ts";
import { scenarios } from "../../web/scenarios.ts";
import { briefSchema } from "../../shared/assistant.ts";
import recording from "../../web/recording.json";

const keys = {
  TYPESAFE_API_KEY: "test",
  TYPESAFE_MODEL: "test",
  OPENROUTER_API_KEY: "test",
  OPENROUTER_MODEL: "test",
};
const sample = scenarios.find((s) => s.room === "Lavanderia")!;

async function fixture(
  text: string,
  orcamento: string | null,
  acao = "Conferir dados",
  requerArquivoRecebido = false,
) {
  const raw = {
    resumo: "Pedido",
    prazo: null,
    orcamento,
    proximoPasso: "Revisar",
    resposta: "Obrigado",
    fluxo: { gatilho: "Ao abrir", acao, parada: "Revisado", requerArquivoRecebido },
  };
  const result = await analyze(
    [
      { id: 18, text: sample.opening },
      { id: 62, text },
    ],
    keys,
    async (url) =>
      Response.json(
        String(url).includes("typesafe")
          ? {
              answers: {
                assunto: { type: "choice", choice: "orcamento", confidence: 1 },
                suficiente: { type: "noul", noul: 1 },
                evidencia: { type: "choice", choice: "fala2", confidence: 1 },
              },
            }
          : { choices: [{ message: { content: JSON.stringify(raw) } }] },
      ),
  );
  expect(result.openRouter).toBe("ok");
  expect(result.evidenceId).toBe(62);
  return result;
}

it.each([
  [sample.followUp, "R$ 8 mil"],
  ["Na verdade, meu teto agora é R$ 6 mil", "R$ 8 mil"],
  ["Corrigindo: antes R$ 8 mil, agora R$ 6 mil", "R$ 6 mil"],
])("orçamento vigente em vez de uma citação antiga · %s", async (line, raw) => {
  const result = await fixture(line, raw);
  expect(result.brief?.orcamento).toBe("R$ 6 mil");
  expect(result.budgetId).toBe(62);
});
it("não aceita valor inventado, parcial ou ambíguo", async () => {
  for (const quote of ["R$ 2 mil", "R$ 6", "R$ 4 mil", null]) {
    const r = await fixture("De R$ 4 mil a R$ 6 mil.", quote);
    expect(r.brief?.orcamento).toBeNull();
    expect(r.budgetId).toBeUndefined();
  }
});
it.each(["Mandar", "Levar", "Passar"])(
  "a confirmação do arquivo independe do verbo · %s",
  async (verb) => {
    const r = await fixture("Tenho o desenho", null, verb + " a planta para o projetista", true);
    expect(r.brief?.fluxo?.gatilho).toContain("confirmar que recebeu");
  },
);
it("preserva o vínculo mesmo após o recorte de mensagens iguais e o mascaramento", async () => {
  const a = Array.from({ length: 10 }, (_, i) => ({
    id: 100 + i * 7,
    text: "Conferir com teste" + i + "@example.org",
  }));
  const rows = excerpt(a);
  expect(rows).toHaveLength(8);
  expect(rows[0]).toEqual({ id: 114, text: "Conferir com [oculto]" });
  expect(rows[7]?.id).toBe(163);
});
it("a gravação corresponde à primeira fala da cozinha e ao contrato da ficha", () => {
  expect(recording.opening).toBe(scenarios.find((s) => s.room === "Cozinha")!.opening);
  expect(recording.category).toBe("orcamento");
  expect(recording.opening).toContain(recording.brief.orcamento);
  expect(briefSchema.parse(recording.brief).orcamento).toBe("R$ 25 mil");
});
it("o servidor não reutiliza falas, trechos específicos ou identificadores dos cenários", () => {
  const files = readdirSync("server", { recursive: true, encoding: "utf8" }).filter((s) =>
    s.endsWith(".ts"),
  );
  expect(files.length).toBeGreaterThan(0);
  const src = files
    .map((path) => readFileSync("server/" + path, "utf8"))
    .join("\n")
    .toLowerCase()
    .replace(/\s+/g, " ");
  expect(src).not.toMatch(
    /web\/scenarios|recording\.json|corrigindo|novo limite|mudei o orçamento/,
  );
  for (const s of scenarios) {
    for (const t of [s.opening, s.followUp]) {
      const words = t.toLowerCase().split(/\s+/);
      for (let i = 0; i + 4 <= words.length; i++)
        expect(src.includes(words.slice(i, i + 4).join(" "))).toBe(false);
    }
  }
});
