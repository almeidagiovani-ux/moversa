import { analyze } from "../server/ai/analyze.ts";
import { settings } from "../server/config.ts";

if (!settings.TYPESAFE_API_KEY || !settings.OPENROUTER_API_KEY) {
  console.error(
    "O ensaio real exige as duas credenciais locais. Para testes offline use npm test.",
  );
  process.exit(1);
}
const sample = [
  "Quero um orçamento para minha cozinha planejada em Limeira.",
  "Posso investir até R$ 25 mil e quero instalar antes de março. Tenho a planta.",
];
const result = await analyze(
  sample.map((text, i) => ({ id: i + 1, text })),
  settings,
  async (url, init) => {
    const provider = new URL(String(url)).hostname;
    const response = await fetch(url, init);
    console.log(provider, response.status);
    if (provider === "openrouter.ai" && response.ok) {
      const data = await response.clone().json();
      console.log("Modelo solicitado retornado", data.model === settings.OPENROUTER_MODEL);
      if (data.model !== settings.OPENROUTER_MODEL) process.exitCode = 1;
    }
    return response;
  },
);
const orcamento = Boolean(result.brief?.orcamento?.includes("25 mil"));
const prazo = Boolean(result.brief?.prazo?.includes("março"));
console.log({
  jev: result.jev,
  openRouter: result.openRouter,
  category: result.category,
  orcamento,
  prazo,
  rascunho: Boolean(result.brief?.resposta),
});
const anchored = result.evidenceId !== null && !!sample[result.evidenceId - 1];
console.log({ evidencia: anchored, fluxo: Boolean(result.brief?.fluxo) });
if (
  result.jev !== "ok" ||
  result.openRouter !== "ok" ||
  result.category !== "orcamento" ||
  !orcamento ||
  !prazo ||
  !anchored ||
  !result.brief?.fluxo
)
  process.exitCode = 1;
