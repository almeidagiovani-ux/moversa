import type { Item, Observations, Scores } from "./qualificacao.ts";
import { z } from "zod";

export const intents = {
  orcamento: "Orçamento",
  medicao: "Medição",
  andamento: "Andamento",
  pos_venda: "Pós-venda",
  outro: "Outro assunto",
} as const;
export type Intent = keyof typeof intents;

export const briefSchema = z.strictObject({
  fluxo: z
    .strictObject({
      requerArquivoRecebido: z.boolean(),
      gatilho: z.string().trim().min(1).max(120),
      acao: z.string().trim().min(1).max(160),
      parada: z.string().trim().min(1).max(140),
    })
    .nullable(),
  resumo: z.string().trim().min(1).max(460),
  orcamento: z.string().trim().max(96).nullable(),
  prazo: z.string().trim().max(96).nullable(),
  proximoPasso: z.string().trim().min(1).max(230),
  resposta: z.string().trim().min(1).max(540),
});
export type Brief = z.infer<typeof briefSchema>;
export type ProviderState = "ok" | "missing" | "unavailable" | "review";
export type Analysis = {
  scores?: Scores;
  observations?: Observations;
  needs?: Item[];
  evidenceId: number | null;
  supportingId?: number;
  budgetId?: number;
  deadlineId?: number;
  category: Intent | null;
  brief: Brief | null;
  jev: ProviderState;
  openRouter: ProviderState;
};
