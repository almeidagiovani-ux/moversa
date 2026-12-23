import type { Brief } from "./assistant.ts";
import type { Breakdown, Checked, Item } from "./qualificacao.ts";
export type EventPayload = {
  client: {};
  hocus: Breakdown;
  qualification: { before: number; after: number; changes: { key: Item; item: Checked }[] };
  plan: { text: string };
  draft: { text: string };
  automation: { flow: NonNullable<Brief["fluxo"]>; needs: Item[] };
  decision: { proposal: number; approved: boolean };
  human: { title: string; detail: string; dealId?: string };
};
export type EventKind = keyof EventPayload;
export type Entry = { [K in EventKind]: { kind: K; payload: EventPayload[K] } }[EventKind] & {
  id: number;
  actor: "humano" | "ia";
  messageId: number | null;
  createdAt: string;
  recorded: boolean;
  state?: "sugerida" | "bloqueada" | "aprovada" | "descartada" | "superada";
  reasons?: string[];
};
