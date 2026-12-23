import { analyze, redact, type Keys } from "./analyze.ts";
import type { RequestBackend } from "./client.ts";
import { citation, type Citation, type Delta } from "../../shared/business.ts";
import type { Snapshot } from "../../shared/chat.ts";

type Source = { id: number; text: string };
export function validateChanges(lines: Source[], fresh: number, changes: Delta, report: Snapshot) {
  const valid = new Map<string, Citation>();
  for (const { campo, valor, message_id } of changes) {
    const source = lines[message_id - 1];
    if (!source || message_id < fresh || valor.includes("[oculto]") || !source.text.includes(valor))
      continue;
    if (campo === "intencao" && (!report.category || !report.evidenceId)) continue;
    if (campo === "investimento" && !/^R\$\s*\d+(?:[.,]\d+)*(?:\s+mil)?$/iu.test(valor)) continue;
    const item = citation.safeParse({
      field: campo,
      value: valor,
      messageId: source.id,
      ...(campo === "intencao" ? { category: report.category } : {}),
    });
    if (item.success) valid.set(campo, item.data);
  }
  // Se Pocus não extraiu um trecho, ainda podemos citar a fala selecionada pelo Hocus.
  if (!valid.has("intencao") && report.category && report.evidenceId) {
    const source = lines.slice(fresh - 1).find((m) => m.id === report.evidenceId);
    const quote = source?.text.split("[oculto]", 1)[0]?.trim() ?? "";
    if (source && quote.length <= 460 && (quote.length >= 15 || !source.text.includes("[oculto]")))
      valid.set("intencao", {
        field: "intencao",
        value: quote,
        messageId: source.id,
        category: report.category,
      });
  }
  return [...valid.values()];
}

// Cada lote leva todas as falas inéditas que couberem, mais até duas anteriores.
export async function accumulate(
  all: Source[],
  through: number,
  current: Citation[],
  keys: Keys,
  fetcher?: RequestBackend,
  reserve?: () => Promise<void>,
  confirmed: Record<string, string> = {},
) {
  let cursor = all.findIndex((m) => m.id > through);
  if (cursor === -1) throw new Error("Sem mensagens novas");
  const state = new Map(current.map((f) => [f.field, f]));
  const changed = new Map<string, Citation>();
  let report: Snapshot | undefined;
  const observations: NonNullable<Snapshot["observations"]> = {};
  const masked = all.map((m) => ({ ...m, text: redact(m.text) }));
  while (cursor < all.length) {
    const start = cursor;
    let size = 0;
    while (
      cursor < all.length &&
      cursor - start < 8 &&
      size + masked[cursor]!.text.length <= 3500
    ) {
      size += masked[cursor++]!.text.length;
    }
    if (cursor === start) throw new Error("Mensagem extensa");
    let from = start;
    while (
      from > 0 &&
      start - from < 2 &&
      cursor - from < 8 &&
      size + masked[from - 1]!.text.length <= 3500
    )
      size += masked[--from]!.text.length;
    const lines = masked.slice(from, cursor);
    const update = {
      context: {
        ficha: Object.fromEntries([...state.values()].map((f) => [f.field, redact(f.value)])),
        primeiraFalaNova: start - from + 1,
        itensConfirmados: Object.fromEntries(
          Object.entries(confirmed).map(([k, v]) => [k, redact(v)]),
        ),
      },
      changes: [] as Delta,
    };
    await reserve?.();
    const output = await analyze(lines, keys, fetcher, update);
    for (const [k, value] of Object.entries(output.observations ?? {})) {
      const key = k as keyof typeof observations;
      if (!observations[key] || value.status !== "faltando") observations[key] = value;
    }
    report = { ...output, observations, through: lines.at(-1)!.id };
    if (output.openRouter === "unavailable" || output.jev === "unavailable") break;
    const patch = validateChanges(lines, update.context.primeiraFalaNova, update.changes, report);
    for (const fact of patch) {
      if (
        fact.field === "intencao" &&
        state.get(fact.field)?.category === fact.category &&
        !update.changes.some((f) => f.campo === "intencao")
      )
        continue;
      if (
        state.get(fact.field)?.value === fact.value &&
        state.get(fact.field)?.category === fact.category
      )
        continue;
      state.set(fact.field, fact);
      changed.set(fact.field, fact);
    }
  }
  if (!report) throw new Error("Sem análise");
  return { report, changes: [...changed.values()] };
}
