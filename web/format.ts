import type { Contact } from "../shared/chat.ts";
import { parseInvestment, shortMoney } from "../shared/commercial.ts";

export function phoneDisplay(number: string) {
  return number.replace(/^\+55(\d{2})(\d+)(\d{4})$/, "($1) $2-$3");
}
export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
export function dateLabel(iso: string) {
  const date = new Date(iso);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === new Date().toDateString()) return "Hoje";
  if (date.toDateString() === yesterday.toDateString()) return "Ontem";
  return date.toLocaleDateString("pt-BR");
}
export function duration(iso: string, now: number) {
  const mins = Math.max(0, Math.floor((now - Date.parse(iso)) / 60000));
  if (mins < 1) return "agora";
  if (mins < 60) return mins + " min";
  if (mins >= 1440) return Math.floor(mins / 1440) + " d";
  return Math.floor(mins / 60) + " h" + (mins % 60 ? " " + (mins % 60) + " min" : "");
}
export const filters = ["Todas", "Aguardando", "Não lidas", "Fechadas"] as const;
export type Filter = (typeof filters)[number];
const clean = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function queue(all: Contact[], search: string, filter: Filter) {
  const query = clean(search.trim());
  const digits = /^[+\d ().-]+$/.test(query) ? query.replace(/\D/g, "") : "";
  const rows = all.filter(
    (c) =>
      (clean(c.name).includes(query) || (digits && c.phone.includes(digits))) &&
      (filter === "Todas" ||
        (filter === "Aguardando" && c.waitingSince) ||
        (filter === "Não lidas" && c.unread > 0) ||
        (filter === "Fechadas" && c.status === "closed")),
  );
  return filter === "Aguardando" ? attendFirst(rows) : rows;
}

// "Atenda primeiro": pedidos de orçamento ou medição esperando, os mais qualificados antes;
// depois, a maior espera. A regra usa só a ficha já calculada e não chama IA.
const sales = (c: Contact) => c.intent === "orcamento" || c.intent === "medicao";
export function attendFirst(rows: Contact[]) {
  const wait = (c: Contact) => (c.waitingSince ? Date.parse(c.waitingSince) : Infinity);
  return [...rows].sort(
    (a, b) =>
      Number(sales(b)) - Number(sales(a)) ||
      (sales(a) ? (b.qualification ?? 0) - (a.qualification ?? 0) : 0) ||
      wait(a) - wait(b),
  );
}
export function attendReason(c: Contact, now: number) {
  const since = c.waitingSince ? duration(c.waitingSince, now) : null;
  const waiting = !since ? "" : since === "agora" ? "chegou agora" : "esperando há " + since;
  if (!sales(c)) return waiting ? waiting[0]!.toUpperCase() + waiting.slice(1) : "";
  const amount = parseInvestment(c.investment ?? undefined);
  const parts = [
    (c.intent === "orcamento" ? "Orçamento" : "Medição") +
      (amount ? " de " + shortMoney(amount) : ""),
  ];
  if (c.qualification != null) parts.push(c.qualification + "% qualificado");
  if (waiting) parts.push(waiting);
  return parts.join(", ");
}
