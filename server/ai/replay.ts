import samples from "../../shared/samples.json" with { type: "json" };
import type { Snapshot } from "../../shared/chat.ts";
import { citation, type Citation } from "../../shared/business.ts";
type Line = { id: number; text: string };
export function replay(lines: Line[]) {
  const match = samples.find(
    (s) => s.inputs.length === lines.length && s.inputs.every((v, i) => lines[i]?.text === v),
  );
  if (!match) return;
  const id = (position: number) => lines[position - 1]!.id;
  const report = { ...match.report, through: id(match.report.through), recorded: true } as Snapshot;
  if (report.evidenceId) report.evidenceId = id(report.evidenceId);
  if (report.supportingId) report.supportingId = id(report.supportingId);
  if (report.budgetId) report.budgetId = id(report.budgetId);
  if (report.deadlineId) report.deadlineId = id(report.deadlineId);
  if (report.observations)
    report.observations = Object.fromEntries(
      Object.entries(report.observations).map(([key, v]) => [
        key,
        { ...v, messageId: v.messageId ? id(v.messageId) : null },
      ]),
    );
  const changes: Citation[] = match.changes.map((f) =>
    citation.parse({ ...f, messageId: id(f.messageId) }),
  );
  return { report, changes };
}
