import { business } from "../server/business.ts";
import type { Citation, Stage } from "../shared/business.ts";
import { settings } from "../server/config.ts";
import { connect } from "../server/db/index.ts";
import { inbox } from "../server/inbox.ts";
import { incoming, type Status } from "../shared/chat.ts";
import { replay } from "../server/ai/replay.ts";
import { scenarios } from "../web/scenarios.ts";

const examples: [string, Status, number, string[]][] = [
  ["André Ribeiro", "closed", 0, ["Obrigado pela atenção!"]],
  ["Bianca Melo", "serving", 0, ["Já enviei a planta do apartamento."]],
  ["João Santos", "serving", 0, ["Qual o prazo para a montagem do escritório?"]],
  ["Helena Lopes", "new", 1, ["Gostei do acabamento em freijó."]],
  [
    "Rafael Costa",
    "new",
    2,
    ["Queria uma visita para medir o closet.", "Conseguem medir na sexta?"],
  ],
  [
    "Marina Alves",
    "serving",
    0,
    [
      "Oi! Queria um orçamento para a cozinha do meu apartamento em Limeira.",
      "Oi, Marina! Claro. Você já tem uma ideia do valor que pretende investir e do prazo?",
      "Até R$ 25 mil. Queria instalar antes de março. Tenho a planta do apartamento, ajuda?",
    ],
  ],
];
// Retratos fictícios já conferidos pelo atendente, independentes de análise.
const showcase: [string, Stage, "orcamento" | "medicao", string, string, string, string][] = [
  ["Lara Nunes", "Lead", "orcamento", "Painel de TV", "R$ 5 mil", "este mês", "Pedir referências"],
  [
    "Leonardo Pires",
    "Qualificado",
    "orcamento",
    "Cozinha em freijó",
    "R$ 28 mil",
    "até abril",
    "Conferir a planta",
  ],
  [
    "Elisa Souza",
    "Medição",
    "medicao",
    "Closet em L",
    "R$ 12 mil",
    "sexta de manhã",
    "Confirmar a visita",
  ],
  [
    "César Araújo",
    "Proposta",
    "orcamento",
    "Balcão para loja",
    "R$ 15 mil",
    "antes de maio",
    "Revisar acabamentos",
  ],
  [
    "Luiza Faria",
    "Ganho",
    "orcamento",
    "Estante de sala",
    "R$ 9 mil",
    "em março",
    "Alinhar a montagem",
  ],
  [
    "Caio Martins",
    "Perdido",
    "orcamento",
    "Armário de corredor",
    "R$ 4 mil",
    "até fevereiro",
    "Arquivar a proposta",
  ],
];
const db = connect(settings.DATABASE_URL);
const store = inbox(db);
try {
  for (const [i, [name, status, unread, lines]] of examples.entries()) {
    const phone = "+551990000000" + i;
    let id = "";
    for (const [j, text] of lines.entries()) {
      const requestId = "570eb3d5-1aae-43fb-a33e-0000000000" + i + j;
      const item =
        j === 1 && i === 5
          ? await store.deliver({ side: "agent", requestId, text, contactId: id })
          : await store.deliver({
              side: "client",
              ...incoming.parse({ name, phone, requestId, text }),
            });
      id = item.contactId;
      if (!item.duplicate) {
        if (j === 0) await store.changeStatus(id, status);
        if (j < lines.length - unread) await store.read(id, item.id);
      }
    }
  }
  const crm = business(db);
  const demo = scenarios.find((scenario) => scenario.room === "Lavanderia")!;
  const phone = incoming.parse({
    name: demo.name,
    phone: demo.phone,
    text: demo.opening,
    requestId: "570eb3d5-1aae-43fb-a33e-000000002400",
  }).phone;
  const existing = await db.$client`select id from contacts where phone=${phone}`;
  // Não acrescentar mensagens a uma conversa que já pertencia ao usuário.
  if (!existing.length) {
    const lines = [];
    for (const [index, text] of [demo.opening, demo.followUp].entries()) {
      const delivered = await store.deliver({
        side: "client",
        ...incoming.parse({
          name: demo.name,
          phone,
          text,
          requestId: "570eb3d5-1aae-43fb-a33e-00000000240" + index,
        }),
      });
      lines.push({ id: delivered.id, text });
      const recorded = replay(lines);
      if (recorded)
        await crm.saveAnalysis(delivered.contactId, recorded.report, recorded.changes, false);
    }
    const id = (await db.$client`select id from contacts where phone=${phone}`)[0]!.id as string;
    const sheet = await crm.sheet(id);
    const facts = sheet.facts
      .filter((fact) => fact.state === "current")
      .map(({ field, value, messageId, category }) => ({
        field,
        value,
        messageId,
        ...(field === "intencao" && category ? { category } : {}),
      }));
    if (facts.length) await crm.manual(id, { revision: sheet.revision, facts }, true);
  }
  for (const [i, [name, stage, category, project, budget, deadline, next]] of showcase.entries()) {
    const text =
      project +
      ". " +
      (category === "medicao" ? "Quero marcar a medição" : "Preciso de um orçamento") +
      " " +
      deadline +
      ". Meu limite é " +
      budget +
      ".";
    const item = await store.deliver({
      side: "client",
      ...incoming.parse({
        name,
        text,
        phone: "+551990000001" + i,
        requestId: "570eb3d5-1aae-43fb-a33e-0000000001" + i + "0",
      }),
    });
    const id = item.contactId;
    // Ajustar somente exemplos recém-criados; não reescrever conversas já usadas.
    if (!item.duplicate && (stage === "Proposta" || stage === "Qualificado")) {
      const days = stage === "Proposta" ? 5 : 2;
      await db.$client`update messages set created_at = now() - (${days} * interval '1 day') where id = ${item.id}`;
    }
    const old = await crm.sheet(id);
    if (item.contactName !== name || (await store.history(id)).length !== 1) continue;
    const fields: Citation[] = [
      { field: "intencao", value: project, messageId: item.id, category },
      { field: "investimento", value: budget, messageId: item.id },
      { field: "prazo", value: deadline, messageId: item.id },
      { field: "proximo_passo", value: next, messageId: item.id },
    ];
    if (old.revision !== 0) {
      // Para bases de demonstração anteriores ao painel, completar somente os exemplos intactos.
      if (
        !old.qualification &&
        old.dealId &&
        old.facts.length === fields.length &&
        fields.every((f) =>
          old.facts.some(
            (v) =>
              v.origin === "humano" &&
              v.state === "current" &&
              v.field === f.field &&
              v.value === f.value &&
              v.messageId === f.messageId &&
              v.category === (f.category ?? null),
          ),
        )
      ) {
        await crm.manual(id, { revision: old.revision, facts: fields });
      }
      continue;
    }
    const confirmed = await crm.manual(id, { revision: 0, facts: fields });
    const saved = await crm.manual(id, { revision: confirmed.revision, facts: fields }, true);
    if (stage !== "Lead")
      await crm.move(saved.dealId!, {
        from: "Lead",
        stage,
        ...(stage === "Perdido" ? { reason: "Preço" as const } : {}),
      });
    await store.changeStatus(id, stage === "Ganho" || stage === "Perdido" ? "closed" : "serving");
    await store.read(id, item.id);
  }
  console.log("Exemplos locais de atendimento e negócios disponíveis.");
} finally {
  await db.$client.end();
}
