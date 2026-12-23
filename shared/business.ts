import { z } from "zod";
import type { Intent } from "./assistant.ts";
import type { Snapshot } from "./chat.ts";

export const fields = ["intencao", "investimento", "prazo", "proximo_passo", "resumo"] as const;
export const titles = {
  intencao: "Intenção",
  investimento: "Investimento",
  prazo: "Prazo",
  proximo_passo: "Próximo passo",
  resumo: "Resumo",
};
export type Field = (typeof fields)[number];
export const stages = ["Lead", "Qualificado", "Medição", "Proposta", "Ganho", "Perdido"] as const;
export type Stage = (typeof stages)[number];
export const reasons = ["Preço", "Prazo", "Sem resposta", "Concorrente", "Outro"] as const;
export function commercial(category?: Intent | null) {
  return category === "orcamento" || category === "medicao";
}
export const citation = z
  .strictObject({
    field: z.enum(fields),
    value: z
      .string()
      .trim()
      .min(1)
      .max(460)
      .refine((v) => !v.includes("\0")),
    messageId: z.number().int().positive().max(2147483647),
    category: z.enum(["orcamento", "medicao", "andamento", "pos_venda", "outro"]).optional(),
  })
  .refine((v) => (v.field === "intencao" ? !!v.category : v.category === undefined));
export type Citation = z.infer<typeof citation>;
export const editSchema = z.strictObject({
  facts: z
    .array(citation)
    .min(1)
    .max(5)
    .refine((list) => new Set(list.map((f) => f.field)).size === list.length),
  revision: z.number().int().nonnegative(),
});
export const stageSchema = z
  .strictObject({
    stage: z.enum(stages),
    from: z.enum(stages),
    reason: z.enum(reasons).optional(),
    detail: z.string().trim().min(1).max(100).optional(),
  })
  .refine((x) =>
    x.stage === "Perdido"
      ? !!x.reason && (x.reason === "Outro" ? !!x.detail : !x.detail)
      : !x.reason && !x.detail,
  );
export type Fact = Citation & {
  id: number;
  origin: "ia" | "humano";
  state: "current" | "pending" | "dismissed" | "previous";
  createdAt: string;
  supersededBy: number | null;
};
export type Deal = {
  id: string;
  contactId: string;
  name: string;
  stage: Stage;
  stageSince: string;
  lostReason: string | null;
  facts: Citation[];
  pending: Fact[];
  qualification: import("./qualificacao.ts").Qualification | null;
  lastClientAt: string | null;
  missingItems: import("./qualificacao.ts").Item[];
  coldDays: number | null;
  investmentAmount: number | null;
  followUp: string;
};
export type Sheet = {
  analyzing?: boolean;
  analysisRunning?: boolean;
  failure?: string;
  qualification: import("./qualificacao.ts").Qualification | null;
  revision: number;
  report: Snapshot | null;
  facts: Fact[];
  dealId: string | null;
};
export const deltaSchema = z
  .array(
    z.strictObject({
      campo: z.enum(fields),
      valor: z.string().trim().min(1).max(460),
      message_id: z.number().int().min(1),
    }),
  )
  .max(5);
export type Delta = z.infer<typeof deltaSchema>;
