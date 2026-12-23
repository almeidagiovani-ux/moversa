import { scenarios } from "../web/scenarios.ts";
import { accumulate } from "../server/ai/update.ts";
import { settings } from "../server/config.ts";
import type { Intent } from "../shared/assistant.ts";

if (!settings.TYPESAFE_API_KEY || !settings.OPENROUTER_API_KEY) {
  console.error("O ensaio usa créditos e exige os dois provedores.");
  process.exit(1);
}

// Duas redações diferentes para cada hipótese. As expectativas ficam fora da aplicação.
const cases: [string, Intent | null, string[], string?][] = [
  [
    "Cozinha",
    "orcamento",
    [
      "Quanto ficaria mobiliar a cozinha do meu apartamento? Tenho o desenho e posso gastar R$ 25 mil.",
    ],
    "R$ 25 mil",
  ],
  [
    "Quarto",
    "medicao",
    [
      "Queria agendar uma visita para tirar as medidas do dormitório na sexta.",
      "Podemos remarcar a medição para o começo da próxima semana?",
    ],
  ],
  [
    "Escritório",
    "andamento",
    [
      "Comprei os armários do escritório e estou aguardando montagem.",
      "Quando os instaladores vão chegar para montar meu pedido 418?",
    ],
  ],
  [
    "Banheiro",
    "pos_venda",
    [
      "A gaveta do gabinete deixou de abrir depois da instalação.",
      "Como aciono o reparo em garantia?",
    ],
  ],
  [
    "Lavanderia",
    "orcamento",
    [
      "Preciso de cotação para um armário na área de serviço. Tenho R$ 8 mil.",
      "Na verdade, meu teto agora é R$ 6 mil.",
    ],
    "R$ 6 mil",
  ],
  ["Varanda", null, ["Olá, tudo bem com vocês?"]],
  [
    "Varanda",
    "orcamento",
    ["Olá, tudo bem com vocês?", "Quanto custa uma bancada para uma sacada coberta?"],
  ],
];
for (const [room, expected, variant, budget] of cases) {
  const sample = scenarios.find((v) => v.room === room)!;
  const original = [sample.opening, sample.followUp].slice(0, variant.length);
  for (const [index, lines] of [original, variant].entries()) {
    const messages = lines.map((text, i) => ({ id: 101 + 3 * i, text }));
    let rawBudget: unknown;
    let modelChecked = false;
    const { report: result, changes } = await accumulate(
      messages,
      0,
      [],
      settings,
      async (url, init) => {
        const response = await fetch(url, init);
        if (new URL(String(url)).hostname === "openrouter.ai" && response.ok) {
          const data = await response.clone().json();
          modelChecked = data.model === settings.OPENROUTER_MODEL;
          rawBudget = JSON.parse(data.choices[0].message.content).mudancas?.find(
            (f: { campo: string }) => f.campo === "investimento",
          )?.valor;
        }
        return response;
      },
    );
    const signal =
      expected === null
        ? result.jev === "review" && !result.brief?.fluxo
        : result.jev === "ok" &&
          !!result.brief?.fluxo &&
          messages.some((m) => m.id === result.evidenceId);
    const modelOK = modelChecked && (!budget || rawBudget === budget);
    const fieldOK =
      !budget ||
      changes.some(
        (f) =>
          f.field === "investimento" && f.value === budget && f.messageId === messages.at(-1)!.id,
      );
    const ok =
      signal && result.category === expected && result.openRouter === "ok" && modelOK && fieldOK;
    console.log(
      room,
      index ? "variante" : "original",
      lines.length,
      result.category,
      result.jev,
      result.openRouter,
      "modelo=" + (modelOK ? "ok" : "revisar"),
      "ficha=" + (fieldOK ? "ok" : "revisar"),
      ok ? "OK" : "Revisar",
    );
    if (!ok) process.exitCode = 1;
  }
}
