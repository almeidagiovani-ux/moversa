import type { TransactionSql } from "postgres";
import type { z } from "zod";
import {
  commercial,
  editSchema,
  stageSchema,
  type Citation,
  type Deal,
  type Fact,
  type Sheet,
} from "../shared/business.ts";
import type { Snapshot } from "../shared/chat.ts";
import type { Database } from "./db/index.ts";
import { InboxError } from "./inbox.ts";
import {
  append,
  refreshQualification,
  analysisEvents,
  timeline,
  decideFlow,
  previewQualification,
} from "./timeline.ts";
import { standard, confirmationSchema } from "../shared/qualificacao.ts";
import { coldDays, followUp, missingItems, parseInvestment } from "../shared/commercial.ts";
import { titles } from "../shared/business.ts";
import { redact } from "./ai/analyze.ts";

type Tx = TransactionSql;
const conflict = () => new InboxError(409, "A ficha mudou. Reabra e confira os dados.");
async function read(tx: Tx, id: string): Promise<Sheet> {
  const [row] =
    await tx`select c.id,s.revision,s.report,s.qualification,d.id as "dealId" from contacts c
 left join client_sheets s on s.contact_id=c.id
 left join deals d on d.contact_id=c.id and d.stage not in ('Ganho','Perdido')
 where c.id=${id}`;
  if (!row) throw new InboxError(404, "Conversa não encontrada.");
  const facts = await tx<
    Fact[]
  >`select id,field,value,category,message_id as "messageId",origin,state,created_at as "createdAt",superseded_by as "supersededBy"
 from facts where contact_id=${id} order by id desc`;
  return {
    qualification: row.qualification ?? null,
    revision: row.revision ?? 0,
    report: row.report ?? null,
    dealId: row.dealId,
    facts,
  };
}
async function readForDisplay(tx: Tx, id: string) {
  const sheet = await read(tx, id);
  if (!sheet.qualification) sheet.qualification = await previewQualification(tx, id, sheet);
  return sheet;
}
async function updateRevision(tx: Tx, id: string) {
  await tx`insert into client_sheets(contact_id,revision) values (${id},1)
 on conflict(contact_id) do update set revision=client_sheets.revision+1`;
}
async function write(
  tx: Tx,
  id: string,
  entry: Citation,
  origin: "humano" | "ia",
  pending = false,
) {
  const state = pending ? "pending" : "current";
  const old =
    await tx`update facts set state='previous' where contact_id=${id} and field=${entry.field} and state=${state} returning id`;
  const [saved] =
    await tx`insert into facts(contact_id,field,value,message_id,category,origin,state)
 values (${id},${entry.field},${entry.value},${entry.messageId},${entry.category ?? null},${origin},${state}) returning id`;
  if (old[0]) await tx`update facts set superseded_by=${saved!.id} where id=${old[0].id}`;
  return saved!.id as number;
}
function values(sheet: Sheet) {
  return sheet.facts
    .filter((f) => f.state === "current")
    .map(({ field, value, messageId, category }) => ({
      field,
      value,
      messageId,
      ...(category ? { category } : {}),
    }));
}
async function mirror(tx: Tx, id: string, create = false) {
  const sheet = await read(tx, id);
  const facts = values(sheet);
  if (create) {
    if (sheet.dealId) throw new InboxError(409, "Este contato já tem um negócio aberto.");
    const kind = facts.find((f) => f.field === "intencao")?.category;
    if (!commercial(kind) || (sheet.report?.category && !commercial(sheet.report.category)))
      throw new InboxError(422, "Apenas orçamento e medição podem virar negócio.");
    await tx`insert into deals(contact_id,facts) values (${id},${JSON.stringify(facts)})`;
  } else if (sheet.dealId)
    await tx`update deals set facts=${JSON.stringify(facts)} where id=${sheet.dealId}`;
}
export function business(db: Database) {
  const sql = db.$client;
  async function locked(id: string, fn: (tx: Tx, sheet: Sheet) => Promise<void>) {
    return sql.begin(async (tx) => {
      await tx`select id from contacts where id=${id} for update`;
      const sheet = await read(tx, id);
      await fn(tx, sheet);
      return read(tx, id);
    });
  }
  async function manual(id: string, input: z.infer<typeof editSchema>, create = false) {
    return locked(id, async (tx, sheet) => {
      if (input.revision !== sheet.revision) throw conflict();
      const classified =
        sheet.report?.category ??
        sheet.facts.find(
          (f) => f.field === "intencao" && f.origin === "ia" && f.state === "current",
        )?.category;
      if (create && classified && !commercial(classified))
        throw new InboxError(422, "Este atendimento não tem intenção comercial.");
      if (
        create &&
        !commercial(
          sheet.facts.find((f) => f.field === "intencao" && f.state === "current")?.category,
        )
      )
        throw new InboxError(
          422,
          "Confirme a intenção comercial na ficha antes de criar o negócio.",
        );
      for (const fact of input.facts) {
        const [source] =
          await tx`select id from messages where contact_id=${id} and side='client' and id=${fact.messageId}`;
        if (!source) throw new InboxError(422, "Escolha uma fala do cliente nesta conversa.");
        if (fact.category && sheet.dealId && !commercial(fact.category))
          throw new InboxError(422, "Um negócio aberto exige orçamento ou medição.");
        if (fact.category && classified && !commercial(classified) && commercial(fact.category))
          throw new InboxError(422, "Este atendimento não tem intenção comercial.");
        const existing = sheet.facts.find((f) => f.state === "current" && f.field === fact.field);
        if (
          existing?.origin === "humano" &&
          existing.value === fact.value &&
          existing.messageId === fact.messageId &&
          (!fact.category || fact.category === existing.category)
        )
          continue;
        await write(tx, id, fact, "humano");
      }
      await mirror(tx, id, create);
      await updateRevision(tx, id);
      await refreshQualification(tx, id, await read(tx, id));
      await append(tx, id, "human", {
        title: create ? "Negócio criado por atendente" : "Ficha confirmada",
        detail: input.facts.map((f) => titles[f.field]).join(" · "),
      });
    });
  }
  async function decide(id: string, factId: number, accept: boolean) {
    return locked(id, async (tx, sheet) => {
      const proposal = sheet.facts.find((f) => f.id === factId && f.state === "pending");
      if (!proposal) throw conflict();
      if (accept) {
        if (sheet.dealId && proposal.category && !commercial(proposal.category))
          throw new InboxError(422, "Este pedido fica no Atendimento.");
        const next = await write(tx, id, proposal, "humano");
        await tx`update facts set state='previous',superseded_by=${next} where id=${factId}`;
        await mirror(tx, id);
      } else await tx`update facts set state='dismissed' where id=${factId}`;
      await updateRevision(tx, id);
      if (accept) await refreshQualification(tx, id, await read(tx, id));
      await append(
        tx,
        id,
        "human",
        {
          title: accept ? "Sugestão aceita" : "Sugestão descartada",
          detail: titles[proposal.field] + " · " + proposal.value,
        },
        proposal.messageId,
      );
    });
  }
  // O processo de análise só grava a ficha. O retrato no quadro só muda em ações humanas.
  async function saveAnalysis(id: string, report: Snapshot, changes: Citation[], reset: boolean) {
    return locked(id, async (tx, sheet) => {
      if ((sheet.report?.through ?? 0) > report.through) throw conflict();
      const available = sheet.facts.filter((f) => f.state === "current");
      for (const fact of changes) {
        const [source] =
          await tx`select text from messages where contact_id=${id} and id=${fact.messageId} and side='client' and id<=${report.through}`;
        if (!source || fact.value.includes("[oculto]") || !redact(source.text).includes(fact.value))
          continue;
        if (sheet.dealId && fact.category && !commercial(fact.category)) continue;
        const existing = available.find((f) => f.field === fact.field);
        if (
          existing?.value === fact.value &&
          (!fact.category || existing.category === fact.category)
        ) {
          await tx`update facts set state='dismissed' where contact_id=${id} and field=${fact.field} and state='pending' and message_id<=${fact.messageId}`;
          continue;
        }
        if (
          sheet.facts.some(
            (f) =>
              f.field === fact.field &&
              f.value === fact.value &&
              f.messageId === fact.messageId &&
              ["pending", "dismissed"].includes(f.state),
          )
        )
          continue;
        await write(tx, id, fact, "ia", !!sheet.dealId || existing?.origin === "humano");
      }
      if (reset && !sheet.dealId && report.openRouter === "ok") {
        for (const f of available)
          if (f.origin === "ia" && !changes.some((c) => c.field === f.field))
            await tx`update facts set state='previous' where id=${f.id}`;
      }
      await updateRevision(tx, id);
      await tx`update client_sheets set report=${JSON.stringify(report)} where contact_id=${id}`;
      await analysisEvents(tx, id, await read(tx, id), report, reset);
    });
  }
  async function board() {
    const rows = await sql<
      Deal[]
    >`select d.id,c.name,c.id as "contactId",d.stage,d.stage_since as "stageSince",d.lost_reason as "lostReason",d.facts,
 s.qualification, (select max(m.created_at) from messages m where m.contact_id=c.id and m.side='client') as "lastClientAt",
 case when d.stage in ('Ganho','Perdido') then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'field',f.field,'value',f.value,'messageId',f.message_id)) from facts f where f.contact_id=c.id and f.state='pending'),'[]'::jsonb) end as pending
 from deals d join contacts c on c.id=d.contact_id left join client_sheets s on s.contact_id=c.id order by d.stage_since desc`;
    return Promise.all(
      rows.map(async (deal) => {
        if (!deal.qualification && deal.stage !== "Ganho" && deal.stage !== "Perdido")
          deal.qualification = await sql.begin(
            "isolation level repeatable read read only",
            async (tx) => (await readForDisplay(tx, deal.contactId)).qualification,
          );
        return {
          ...deal,
          missingItems: missingItems(deal.qualification),
          coldDays:
            deal.stage === "Ganho" || deal.stage === "Perdido"
              ? null
              : coldDays(deal.lastClientAt, Date.now()),
          investmentAmount: parseInvestment(
            deal.facts.find((fact) => fact.field === "investimento")?.value,
          ),
          followUp: followUp(
            deal.facts.find((fact) => fact.field === "intencao")?.value ?? "seu projeto",
            deal.qualification,
          ),
        };
      }),
    );
  }
  async function move(id: string, input: z.infer<typeof stageSchema>) {
    const { stage, from, reason, detail } = input;
    const lost = reason === "Outro" ? "Outro · " + detail : (reason ?? null);
    return sql.begin(async (tx) => {
      const [owner] = await tx`select contact_id from deals where id=${id}`;
      if (!owner) throw new InboxError(404, "Negócio não encontrado.");
      await tx`select id from contacts where id=${owner.contact_id} for update`;
      const [row] =
        await tx`update deals set stage=${stage},stage_since=clock_timestamp(),lost_reason=${lost}
 where id=${id} and stage=${from} and stage not in ('Ganho','Perdido') and stage<>${stage} returning id`;
      if (!row) throw new InboxError(409, "A etapa mudou ou o negócio já foi encerrado.");
      await append(tx, owner.contact_id, "human", {
        title: "Etapa → " + stage,
        detail: from + " → " + stage + (lost ? " · " + lost : ""),
        dealId: id,
      });
      return { stage };
    });
  }
  async function reopen(id: string) {
    return sql.begin(async (tx) => {
      const [owner] = await tx`select contact_id from deals where id=${id}`;
      if (!owner) throw new InboxError(404, "Negócio não encontrado.");
      await tx`select id from contacts where id=${owner.contact_id} for update`;
      const [deal] = await tx`select stage,stage_since from deals where id=${id} for update`;
      if (!deal || !["Ganho", "Perdido"].includes(deal.stage))
        throw new InboxError(409, "Este negócio não está encerrado.");
      const [open] =
        await tx`select id from deals where contact_id=${owner.contact_id} and stage not in ('Ganho','Perdido') limit 1`;
      if (open) throw new InboxError(409, "Este contato já possui outro negócio aberto.");
      const [event] =
        await tx`select payload->>'detail' as detail from timeline_events where contact_id=${owner.contact_id} and kind='human' and created_at>=${deal.stage_since} and payload->>'title'=${"Etapa → " + deal.stage} and (payload->>'dealId'=${id} or payload->>'dealId' is null) order by id asc limit 1`;
      const previous = String(event?.detail ?? "").split(" → ")[0] ?? "";
      const stage = ["Lead", "Qualificado", "Medição", "Proposta"].includes(previous)
        ? previous
        : "Proposta";
      await tx`update deals set stage=${stage},stage_since=clock_timestamp(),lost_reason=null where id=${id}`;
      await append(tx, owner.contact_id, "human", {
        title: "Negócio reaberto",
        detail: deal.stage + " → " + stage,
        dealId: id,
      });
      return { stage };
    });
  }
  async function confirm(id: string, input: z.infer<typeof confirmationSchema>) {
    return locked(id, async (tx, sheet) => {
      if (sheet.revision !== input.revision) throw conflict();
      const { key, messageId, value } = input;
      if (!sheet.qualification?.applies || (sheet.qualification.visit && key === "medidas"))
        throw new InboxError(422, "Item fora da qualificação.");
      const [source] =
        await tx`select id from messages where contact_id=${id} and side='client' and id=${messageId}`;
      if (!source) throw new InboxError(422, "Escolha uma fala do cliente.");
      if (key === "investimento" || key === "prazo") {
        await write(tx, id, { field: key, messageId, value }, "humano");
        await mirror(tx, id);
      }
      await updateRevision(tx, id);
      await refreshQualification(tx, id, await read(tx, id), undefined, false, input);
      await append(
        tx,
        id,
        "human",
        { title: "Item confirmado", detail: standard[key][0] + " · " + value },
        messageId,
      );
    });
  }
  return {
    confirm,
    events: (id: string) =>
      sql.begin("isolation level repeatable read read only", async (tx) =>
        timeline(tx, id, (await readForDisplay(tx, id)).qualification),
      ),
    review: (id: string, proposal: number, approved: boolean) =>
      locked(id, async (tx, sheet) => {
        if (!sheet.qualification) sheet.qualification = await previewQualification(tx, id, sheet);
        return decideFlow(tx, id, sheet, proposal, approved);
      }),
    sheet: (id: string) =>
      sql.begin("isolation level repeatable read read only", (tx) => readForDisplay(tx, id)),
    manual,
    decide,
    saveAnalysis,
    board,
    move,
    reopen,
  };
}
