import { z } from "zod";
import type { Analysis } from "./assistant.ts";

export const statuses = ["new", "serving", "closed"] as const;
export type Status = (typeof statuses)[number];
export const labels: Record<Status, string> = {
  new: "Novo",
  serving: "Em atendimento",
  closed: "Fechado",
};
export const statusChange = z.strictObject({ status: z.enum(statuses) });
export const contactPath = z.object({ id: z.uuid() });
export const markRead = z.strictObject({ through: z.number().int().positive().max(2147483647) });

export const brazilPhone = z
  .string()
  .trim()
  .max(26)
  .regex(/^\+?[\d ()-]+$/)
  .transform((t) => t.replace(/\D/g, ""))
  .transform((n) => (n.length >= 12 && n.startsWith("55") ? n.slice(2) : n))
  .pipe(z.string().regex(/^[1-9]\d(?:9\d{8}|[2-5]\d{7})$/))
  .transform((n) => "+55" + n);
export const identity = z.strictObject({
  name: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/\p{L}/u)
    .regex(/^[^\p{Cc}]+$/u),
  phone: brazilPhone,
});
export const outgoing = z.strictObject({
  requestId: z.uuid(),
  text: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .refine((t) => !t.includes("\0")),
});
export const incoming = identity.extend(outgoing.shape);
export type Identity = z.infer<typeof identity>;
export type Outgoing = z.infer<typeof outgoing>;
export type Incoming = z.infer<typeof incoming>;
export type Contact = Identity & {
  id: string;
  status: Status;
  lastText: string;
  updatedAt: string;
  unread: number;
  waitingSince: string | null;
  // Dados da ficha usados só para ordenar "Atenda primeiro"; ausentes quando não há análise.
  intent?: string | null;
  qualification?: number | null;
  investment?: string | null;
};
export type Message = { id: number; text: string; side: "client" | "agent"; createdAt: string };
export type Receipt = { contactId: string; contactName: string; id: number; duplicate: boolean };
export type Snapshot = Analysis & { through: number; recorded?: boolean };
export type Capabilities = { jev: boolean; openRouter: boolean };
