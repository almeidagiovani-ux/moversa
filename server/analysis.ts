import type { Database } from "./db/index.ts";
import type { Keys } from "./ai/analyze.ts";
import type { RequestBackend } from "./ai/client.ts";
import { business } from "./business.ts";
import { inbox, InboxError } from "./inbox.ts";
import { accumulate } from "./ai/update.ts";
import { scheduler } from "./ai/scheduler.ts";
import { replay } from "./ai/replay.ts";
import type { Snapshot } from "../shared/chat.ts";

export function analysisQueue(
  db: Database,
  keys: Keys,
  notify: () => void,
  fetcher?: RequestBackend,
) {
  const crm = business(db),
    store = inbox(db);
  const enabled = !!(keys.OPENROUTER_API_KEY || keys.TYPESAFE_API_KEY);
  const calls: number[] = [];
  const shutdown = new AbortController();
  const reserve = async (continuing: boolean): Promise<void> => {
    const now = Date.now();
    while (calls.length && calls[0]! <= now - 60000) calls.shift();
    if (calls.length >= 6) {
      if (!continuing) throw new InboxError(429, "Limite de análises. Tente em um minuto.");
      const { setTimeout: pause } = await import("node:timers/promises");
      await pause(Math.max(1, calls[0]! + 60001 - now), undefined, { signal: shutdown.signal });
      return reserve(true);
    }
    calls.push(now);
  };
  async function execute(id: string, reset: boolean): Promise<Snapshot> {
    const sheet = await crm.sheet(id);
    const messages = (await store.history(id)).filter((m) => m.side === "client");
    const last = messages.at(-1)!;
    if (!enabled) {
      const example = replay(messages);
      if (!example)
        return (
          sheet.report ?? {
            through: last.id,
            jev: "missing",
            openRouter: "missing",
            brief: null,
            evidenceId: null,
            category: null,
          }
        );
      const changes = reset
        ? [
            ...new Map(
              messages
                .flatMap((_, i) => replay(messages.slice(0, i + 1))?.changes ?? [])
                .map((f) => [f.field, f]),
            ).values(),
          ]
        : example.changes;
      await crm.saveAnalysis(id, example.report, changes, reset);
      notify();
      return example.report;
    }
    const through = reset || sheet.report?.recorded ? 0 : (sheet.report?.through ?? 0);
    if (through >= last.id && sheet.report) return sheet.report;
    const current = reset ? [] : sheet.facts.filter((f) => f.state === "current");
    let batches = 0;
    const { report, changes } = await accumulate(
      messages,
      through,
      current,
      keys,
      fetcher,
      () => reserve(batches++ > 0),
      Object.fromEntries(
        Object.entries(sheet.qualification?.values ?? {}).flatMap(([key, v]) =>
          v.status === "ok" && v.valor && (!reset || v.origin === "humano") ? [[key, v.valor]] : [],
        ),
      ),
    );
    if (report.jev === "unavailable" || report.openRouter === "unavailable") {
      if (sheet.report)
        throw new InboxError(503, "Análise indisponível. A ficha anterior foi preservada.");
      return report;
    }
    await crm.saveAnalysis(id, report, changes, reset);
    notify();
    return report;
  }
  const queue = scheduler(execute, 5000, notify);
  return {
    ...queue,
    async close() {
      shutdown.abort();
      await queue.close();
    },
    async received(id: string) {
      if (enabled) queue.schedule(id);
      else await execute(id, false);
    },
  };
}
