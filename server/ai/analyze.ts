import type { Analysis, Brief } from "../../shared/assistant.ts";
import { classify } from "./jev.ts";
import { summarize, type Context } from "./openrouter.ts";
import type { Delta } from "../../shared/business.ts";
import type { RequestBackend } from "./client.ts";

export type Keys = {
  TYPESAFE_API_KEY: string;
  TYPESAFE_MODEL: string;
  OPENROUTER_API_KEY: string;
  OPENROUTER_MODEL: string;
};

type Source = { id: number; text: string };

export function redact(text: string) {
  return text
    .trim()
    .replace(/https?:\/\/\S+|\S+@\S+\.\S+|(?:apikey_|sk-or-)[\w-]+/gi, "[oculto]")
    .replace(
      /(?:\+55[ .-]?(?:\(?\d{2}\)?[ .-]?)?\d{4,5}[ .-]?\d{4}|\(\d{2}\)[ .-]?\d{4,5}[ .-]?\d{4}|\b\d{2}[ .-]\d{4,5}[ .-]?\d{4}|\b9\d{4}[ .-]?\d{4})\b/g,
      "[oculto]",
    );
}

// A posição é local ao recorte. IDs e texto original nunca seguem para os modelos.
export function excerpt(messages: Source[]) {
  const selected: Source[] = [];
  let remaining = 3500;
  for (const m of messages.slice(-8).reverse()) {
    const text = redact(m.text).slice(-remaining);
    if (!text) continue;
    selected.unshift({ id: m.id, text });
    remaining -= text.length + 1;
    if (remaining <= 0) break;
  }
  return selected;
}

// Só reconcilia uma citação antiga com uma quantia única mais recente.
// Em falas com vários valores, exige que o modelo aponte o último explicitamente.
function budget(messages: Source[], quote: string | null) {
  if (!quote) return;
  const turns = messages.map(({ id, text }) => ({
    id,
    amounts: text.match(/R\$\s*\d+(?:[.,]\d+)*(?:\s+mil\b)?/gi) ?? Array<string>(),
  }));
  const latest = turns.findLast((t) => t.amounts.length > 0);
  if (!latest) return;
  const value = latest.amounts.at(-1)!;
  const old = turns.some((t) => t.id !== latest.id && t.amounts.includes(quote));
  if (quote === value || (old && latest.amounts.length === 1)) return { value, id: latest.id };
}

function verify(messages: Source[], raw: Brief, report: Analysis) {
  const money = budget(messages, raw.orcamento);
  const quote = raw.prazo;
  const date =
    quote && !quote.includes("[oculto]")
      ? messages.findLast((m) => m.text.includes(quote))
      : undefined;
  const fluxo = report.category && report.evidenceId !== null ? raw.fluxo : null;
  if (fluxo?.requerArquivoRecebido)
    fluxo.gatilho = "Após o atendente confirmar que recebeu o arquivo legível";
  if (money) report.budgetId = money.id;
  if (date) report.deadlineId = date.id;
  report.brief = { ...raw, fluxo, orcamento: money?.value ?? null, prazo: date ? quote : null };
}

export async function analyze(
  messages: Source[],
  keys: Keys,
  fetcher: RequestBackend = fetch,
  update?: { context: Context; changes: Delta },
): Promise<Analysis> {
  const selected = update ? messages : excerpt(messages);
  const lines = selected.map((m) => m.text);
  if (!lines.length) throw new Error("Conversa vazia");
  const report: Analysis = {
    category: null,
    evidenceId: null,
    brief: null,
    jev: "missing",
    openRouter: "missing",
  };
  let signal = null;
  if (keys.TYPESAFE_API_KEY) {
    try {
      const judgment = await classify(lines, keys.TYPESAFE_API_KEY, keys.TYPESAFE_MODEL, fetcher);
      report.scores = judgment.scores;
      report.evidenceId = selected[judgment.index]?.id ?? null;
      if (judgment.supportingIndex !== undefined)
        report.supportingId = selected[judgment.supportingIndex]!.id;
      if (judgment.category) {
        report.category = judgment.category;
        signal = { ...judgment, category: judgment.category };
      }
      report.jev = signal ? "ok" : "review";
    } catch {
      report.jev = "unavailable";
    }
  }
  if (keys.OPENROUTER_API_KEY) {
    try {
      const raw = await summarize(
        lines,
        signal,
        keys.OPENROUTER_API_KEY,
        keys.OPENROUTER_MODEL,
        fetcher,
        update?.context,
      );
      const { mudancas, qualificacao, dependencias, ...brief } = raw;
      if (qualificacao) {
        report.needs = dependencias;
        report.observations = Object.fromEntries(
          Object.entries(qualificacao).map(([k, obs]) => [
            k,
            { ...obs, messageId: obs.messageId ? (selected[obs.messageId - 1]?.id ?? null) : null },
          ]),
        );
      }
      if (update) update.changes.push(...mudancas);
      verify(selected, brief, report);
      report.openRouter = "ok";
    } catch {
      report.openRouter = "unavailable";
    }
  }
  return report;
}
