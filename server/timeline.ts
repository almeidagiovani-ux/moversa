import type { TransactionSql as Tx } from "postgres";
import type { Entry, EventKind, EventPayload } from "../shared/timeline.ts";
import {
  items,
  standard,
  describesLayout,
  type Item,
  type Qualification,
  type Checked,
  type Observations,
} from "../shared/qualificacao.ts";
import type { Snapshot } from "../shared/chat.ts";
import type { Intent } from "../shared/assistant.ts";
import { commercial, type Sheet } from "../shared/business.ts";
import { redact } from "./ai/analyze.ts";
import { InboxError } from "./inbox.ts";

export async function append<K extends EventKind>(
  tx: Tx,
  id: string,
  kind: K,
  payload: EventPayload[K],
  messageId: number | null = null,
  recorded = false,
) {
  const actor =
    kind === "human" ||
    kind === "decision" ||
    (kind === "qualification" && !recorded && messageId === null)
      ? "humano"
      : "ia";
  await tx`insert into timeline_events(contact_id,kind,payload,actor,message_id,recorded) values (${id},${kind},${JSON.stringify(payload)},${actor},${messageId},${recorded})`;
}

type Source = { id: number; text: string };
export function evaluate(
  previous: Qualification | null,
  observations: Observations,
  clients: Source[],
  manual: Partial<Record<Item, Checked>>,
  kind?: Intent | null,
  reset = false,
): Qualification {
  const visit = kind === "medicao";
  const applies = commercial(kind);
  const values = {} as Record<Item, Checked>;
  const changed: Item[] = [];
  const sources = new Map(clients.map((m) => [m.id, redact(m.text)]));
  let count = 0;
  for (const key of items) {
    const old = previous?.values[key];
    const obs = observations[key];
    let value: Checked = { status: "faltando", valor: null, messageId: null, origin: "ia" };
    if (!reset && old) value = old;
    if (obs && obs.status !== "faltando") {
      const text = obs.messageId ? sources.get(obs.messageId) : null;
      const valid = !!(
        text &&
        obs.valor?.trim() &&
        !obs.valor.includes("[oculto]") &&
        text.includes(obs.valor)
      );
      if (!valid)
        value = {
          status: "incerto",
          valor: null,
          messageId: text ? obs.messageId : null,
          origin: "ia",
          reason: "Valor não encontrado na mensagem citada.",
        };
      else if (key === "configuracao" && !describesLayout(obs.valor!))
        value = {
          ...obs,
          origin: "ia",
          status: "incerto",
          reason: "A fala não confirma a divisão interna do móvel.",
        };
      else if (key === "arquivo")
        value = {
          ...obs,
          origin: "ia",
          status: "incerto",
          reason: "A equipe precisa confirmar o recebimento e a leitura do arquivo.",
        };
      else
        value = {
          ...obs,
          origin: "ia",
          ...(obs.status === "incerto"
            ? { reason: "Informação ambígua. Confirme com o cliente." }
            : {}),
        };
    }
    if (old?.origin === "humano") value = old;
    if (manual[key]) value = manual[key]!;
    if (value.status === "ok" && !(visit && key === "medidas")) count++;
    if (
      (old?.status ?? "faltando") !== value.status ||
      (old?.valor ?? null) !== value.valor ||
      (old?.messageId ?? null) !== value.messageId ||
      (old && old.origin !== value.origin)
    )
      changed.push(key);
    values[key] = value;
  }
  const total = items.length - (visit ? 1 : 0);
  const percent = Math.round((count * 100) / total);
  return {
    values,
    count,
    total,
    visit,
    percent,
    applies,
    changed,
    change: previous?.applies ? percent - previous.percent : 0,
  };
}

export async function refreshQualification(
  tx: Tx,
  id: string,
  sheet: Sheet,
  report?: Snapshot,
  reset = false,
  confirmed?: { key: Item; messageId: number; value: string },
) {
  const previous = sheet.qualification;
  const intent = sheet.facts.find((f) => f.field === "intencao" && f.state === "current");
  const kind =
    intent?.origin === "humano"
      ? intent.category
      : (report?.category ?? intent?.category ?? sheet.report?.category);
  const observations = { ...report?.observations };
  const manual: Partial<Record<Item, Checked>> = {};
  for (const fact of sheet.facts) {
    if (fact.state !== "current" || !(fact.field === "investimento" || fact.field === "prazo"))
      continue;
    const v = { status: "ok" as const, valor: fact.value, messageId: fact.messageId };
    if (fact.origin === "humano") manual[fact.field] = { ...v, origin: "humano" };
    else if (!observations[fact.field] || observations[fact.field]?.status === "faltando")
      observations[fact.field] = v;
  }
  if (confirmed)
    manual[confirmed.key] = {
      status: "ok",
      origin: "humano",
      valor: confirmed.value,
      messageId: confirmed.messageId,
    };
  const sources = await tx<
    Source[]
  >`select id,text from messages where contact_id=${id} and side='client'`;
  const next = evaluate(previous, observations, sources, manual, kind, reset);
  await tx`update client_sheets set qualification=${JSON.stringify(next)} where contact_id=${id}`;
  if (
    next.applies &&
    (next.changed.length || !previous?.applies || previous.visit !== next.visit)
  ) {
    await append(
      tx,
      id,
      "qualification",
      {
        before: previous?.applies ? previous.percent : 0,
        after: next.percent,
        changes: next.changed.map((key) => ({ key, item: next.values[key] })),
      },
      report?.through ?? null,
      report?.recorded,
    );
  }
}
// Reconstrói apenas para leitura as fichas antigas sem cálculo persistido.
export async function previewQualification(tx: Tx, id: string, sheet: Sheet) {
  if (sheet.qualification) return sheet.qualification;
  const intent = sheet.facts.find((fact) => fact.field === "intencao" && fact.state === "current");
  const kind =
    intent?.origin === "humano" ? intent.category : (sheet.report?.category ?? intent?.category);
  if (!commercial(kind)) return null;
  const observations = { ...sheet.report?.observations };
  const manual: Partial<Record<Item, Checked>> = {};
  for (const fact of sheet.facts) {
    if (fact.state !== "current" || !(fact.field === "investimento" || fact.field === "prazo"))
      continue;
    const value = { status: "ok" as const, valor: fact.value, messageId: fact.messageId };
    if (fact.origin === "humano") manual[fact.field] = { ...value, origin: "humano" };
    else if (!observations[fact.field] || observations[fact.field]?.status === "faltando")
      observations[fact.field] = value;
  }
  const sources = await tx<
    Source[]
  >`select id,text from messages where contact_id=${id} and side='client'`;
  return evaluate(null, observations, sources, manual, kind);
}
export async function analysisEvents(
  tx: Tx,
  id: string,
  sheet: Sheet,
  report: Snapshot,
  reset: boolean,
) {
  const { category, scores, evidenceId, supportingId, brief, recorded } = report;
  const src = evidenceId ?? report.through;
  if (scores)
    await append(tx, id, "hocus", { category, scores, evidenceId, supportingId }, src, recorded);
  await refreshQualification(tx, id, sheet, report, reset);
  if (!brief) return;
  await append(tx, id, "plan", { text: brief.proximoPasso }, src, recorded);
  await append(tx, id, "draft", { text: brief.resposta }, src, recorded);
  if (brief.fluxo && category && evidenceId)
    await append(
      tx,
      id,
      "automation",
      { flow: brief.fluxo, needs: report.needs ?? [] },
      evidenceId,
      recorded,
    );
}
export async function timeline(tx: Tx, id: string, q: Qualification | null) {
  const events = await tx<
    Entry[]
  >`select id,kind,payload,actor,message_id as "messageId",created_at as "createdAt",recorded from timeline_events where contact_id=${id} order by id desc`;
  const decisions = new Map<number, boolean>();
  const latestAutomation = events.find((event) => event.kind === "automation")?.id;
  for (const e of events)
    if (e.kind === "decision") decisions.set(e.payload.proposal, e.payload.approved);
  for (const e of events) {
    if (e.kind !== "automation") continue;
    const deps = new Set(e.payload.needs);
    if (e.payload.flow.requerArquivoRecebido) deps.add("arquivo");
    const missing = [...deps].filter((k) => q?.values[k].status !== "ok");
    const decision = decisions.get(e.id);
    e.state =
      decision !== undefined
        ? decision
          ? "aprovada"
          : "descartada"
        : e.id !== latestAutomation
          ? "superada"
          : missing.length
            ? "bloqueada"
            : "sugerida";
    e.reasons = missing.map((k) => standard[k][0]);
  }
  return events;
}
export async function decideFlow(
  tx: Tx,
  id: string,
  sheet: Sheet,
  proposal: number,
  approved: boolean,
) {
  const row = (await timeline(tx, id, sheet.qualification)).find(
    (e) => e.id === proposal && e.kind === "automation",
  );
  if (!row) throw new InboxError(404, "Proposta não encontrada nesta conversa.");
  if (row.state !== "sugerida")
    throw new InboxError(
      409,
      row.state === "bloqueada"
        ? "Faltam informações para liberar a proposta."
        : "Essa proposta já foi revisada.",
    );
  await append(tx, id, "decision", { proposal, approved }, row.messageId);
}
