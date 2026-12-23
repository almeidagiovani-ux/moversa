import { z } from "zod";
import type { Intent } from "./assistant.ts";

export const criteria = [
  { key: "pedido", label: "Pedido concreto", threshold: 0.75 },
  { key: "intencao", label: "Intenção", threshold: 0.65 },
  { key: "evidencia", label: "Evidência", threshold: 0.5 },
] as const;
export type Scores = Record<(typeof criteria)[number]["key"], number>;
export const standard = {
  ambiente: ["Ambiente", "Para qual ambiente seria o móvel?"],
  medidas: [
    "Medidas",
    "Você tem as medidas aproximadas do espaço? Se não tiver, a gente agenda uma medição.",
  ],
  configuracao: ["Configuração", "Como imagina a divisão interna: portas, gavetas, prateleiras?"],
  material: ["Material", "Tem preferência de material ou acabamento?"],
  investimento: ["Orçamento", "Qual faixa de investimento você tem em mente?"],
  prazo: ["Prazo", "Para quando você precisa do móvel instalado?"],
  cidade: ["Cidade", "Em qual cidade seria a instalação?"],
  arquivo: ["Planta ou fotos", "Consegue enviar a planta ou fotos do local?"],
  decisor: ["Quem decide", "Mais alguém vai participar da escolha do projeto?"],
} as const;
// O nome do móvel sozinho não descreve a sua divisão interna.
export function describesLayout(text: string) {
  return /\b(?:porta|gaveta|prateleira|nicho|divisória|divisao|divisão|módulo|repartição|compartimento|cabideiro|gavetão|gavetões|sapateira|divisões|sem divisões|vão livre)s?\b/iu.test(
    text,
  );
}
export type Item = keyof typeof standard;
export const items = Object.keys(standard) as [Item, ...Item[]];
export const itemKey = z.enum(items);
const observation = z.strictObject({
  status: z.enum(["ok", "faltando", "incerto"]),
  valor: z.string().trim().max(180).nullable(),
  messageId: z.number().int().positive().nullable(),
});
export const evidenceSchema = z.strictObject(
  Object.fromEntries(items.map((k) => [k, observation])) as Record<Item, typeof observation>,
);
export type Observation = z.infer<typeof observation>;
export type Observations = Partial<Record<Item, Observation>>;
export type Checked = Observation & { reason?: string; origin: "ia" | "humano" };
export type Qualification = {
  applies: boolean;
  total: number;
  visit: boolean;
  count: number;
  percent: number;
  change: number;
  changed: Item[];
  values: Record<Item, Checked>;
};
export const bands = [
  { min: 80, label: "Pronto para proposta", color: "#126046" },
  { min: 40, label: "Em qualificação", color: "#865000" },
  { min: 0, label: "Inicial", color: "#4E5F5A" },
] as const;
export type Breakdown = {
  category: Intent | null;
  evidenceId: number | null;
  supportingId?: number;
  scores?: Scores;
};
export const confirmationSchema = z
  .strictObject({
    key: itemKey,
    fileChecked: z.literal(true).optional(),
    value: z.string().trim().min(1).max(180),
    messageId: z.number().int().positive(),
    revision: z.number().int().nonnegative(),
  })
  .refine((v) => v.key !== "arquivo" || v.fileChecked === true, "Confirme a leitura do arquivo.");
