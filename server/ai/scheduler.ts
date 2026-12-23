import { InboxError } from "../inbox.ts";
import type { Snapshot } from "../../shared/chat.ts";

type Work = (id: string, reset: boolean) => Promise<Snapshot>;
type Job = { timer?: ReturnType<typeof setTimeout>; running?: Promise<Snapshot>; again: boolean };
export function scheduler(work: Work, wait = 5000, changed: () => void = () => {}) {
  const failures = new Map<string, string>();
  const jobs = new Map<string, Job>();
  let stopped = false;
  function run(id: string, reset = false): Promise<Snapshot> {
    const job = jobs.get(id) ?? { again: false };
    if (job.running) throw new InboxError(409, "Análise em andamento. Aguarde a atualização.");
    clearTimeout(job.timer);
    jobs.set(id, job);
    failures.delete(id);
    job.running = work(id, reset)
      .then((report) => {
        if (report.jev === "unavailable" || report.openRouter === "unavailable")
          failures.set(id, "Não foi possível completar a análise. Tente de novo.");
        return report;
      })
      .catch((error) => {
        failures.set(
          id,
          error instanceof InboxError ? error.message : "Falha na análise. Tente de novo.",
        );
        throw error;
      })
      .finally(() => {
        jobs.delete(id);
        if (job.again && !stopped) schedule(id, 0);
        if (!stopped) changed();
      });
    changed();
    return job.running;
  }
  function schedule(id: string, delay = wait) {
    if (stopped) return;
    const job = jobs.get(id) ?? { again: false };
    if (job.running) {
      job.again = true;
      return;
    }
    clearTimeout(job.timer);
    jobs.set(id, job);
    job.timer = setTimeout(() => {
      void run(id).catch((e) => {
        if (e instanceof InboxError && e.status === 429 && !jobs.has(id)) schedule(id, 60000);
      });
    }, delay);
  }
  return {
    schedule,
    run,
    status: (id: string) => ({
      analyzing: jobs.has(id),
      analysisRunning: !!jobs.get(id)?.running,
      failure: failures.get(id),
    }),
    async close() {
      stopped = true;
      for (const j of jobs.values()) clearTimeout(j.timer);
      await Promise.allSettled([...jobs.values()].map((j) => j.running));
      jobs.clear();
    },
  };
}
