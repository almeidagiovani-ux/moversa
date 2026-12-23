import { items, standard, type Qualification } from "./qualificacao.ts";

export const COLD_AFTER_DAYS = 3;
const DAY = 24 * 60 * 60 * 1000;

export function missingItems(q: Qualification | null) {
  if (!q?.applies) return [];
  return items.filter((key) => (!q.visit || key !== "medidas") && q.values[key]?.status !== "ok");
}

export function coldDays(lastClientAt: string | null, now: number) {
  if (!lastClientAt) return null;
  const days = (now - Date.parse(lastClientAt)) / DAY;
  return Number.isFinite(days) && days > COLD_AFTER_DAYS ? Math.floor(days) : null;
}

export function followUp(intent: string, q: Qualification | null) {
  const pending = missingItems(q)[0];
  const subject = intent.trim().replace(/[.!?]+$/u, "");
  return `Olá! Retomando seu pedido: ${subject}. Gostaria de continuar ajudando com seu projeto.${pending ? " " + standard[pending][1] : ""}`;
}

// Aceita apenas um valor monetário inequívoco, sem transformar faixas em estimativas.
export function parseInvestment(value: string | undefined) {
  if (!value) return null;
  const match =
    /^\s*(?:at[eé]\s+)?(?:R\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?\s*(mil)?\s*$/iu.exec(
      value,
    );
  if (!match) return null;
  const amount = Number(match[1]!.replaceAll(".", "") + "." + (match[2] ?? "0"));
  return Number.isFinite(amount) ? amount * (match[3] ? 1000 : 1) : null;
}

// Valor curto para o cabeçalho das etapas: "R$ 41 mil", "R$ 12,5 mil", "R$ 1,2 mi".
export function shortMoney(amount: number) {
  const number = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  if (amount >= 1_000_000) return "R$ " + number(amount / 1_000_000) + " mi";
  if (amount >= 1000) return "R$ " + number(amount / 1000) + " mil";
  return "R$ " + number(amount);
}

export function laneTotal(amounts: (number | null)[]) {
  const known = amounts.filter((amount): amount is number => amount !== null);
  const unknown = amounts.length - known.length;
  const parts = [];
  if (known.length) parts.push(shortMoney(known.reduce((sum, amount) => sum + amount, 0)));
  if (unknown) parts.push((known.length ? "+" : "") + unknown + " a confirmar");
  return parts.join(" · ") || "Sem valores";
}
