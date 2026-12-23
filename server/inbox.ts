import { and, asc, desc, eq, lt, lte, sql } from "drizzle-orm";
import type { Contact, Incoming, Outgoing, Receipt, Status } from "../shared/chat.ts";
import type { Database } from "./db/index.ts";
import { contacts as c, messages as m } from "./db/schema.ts";

export class InboxError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
function found<T>(row: T | undefined): T {
  if (!row) throw new InboxError(404, "Conversa não encontrada.");
  return row;
}
type Delivery = ({ side: "client" } & Incoming) | ({ side: "agent"; contactId: string } & Outgoing);

export function inbox(db: Database) {
  async function deliver(input: Delivery): Promise<Receipt> {
    return db.transaction(async (tx) => {
      if (input.side === "client") {
        await tx
          .insert(c)
          .values({ name: input.name, phone: input.phone })
          .onConflictDoNothing({ target: c.phone });
      }
      // Serializa a gravação de uma conversa sem bloquear os demais contatos.
      const contact = found(
        (
          await tx
            .select()
            .from(c)
            .where(input.side === "client" ? eq(c.phone, input.phone) : eq(c.id, input.contactId))
            .for("update")
        )[0],
      );
      const { requestId, text, side } = input;
      const contactId = contact.id;
      const [saved] = await tx
        .insert(m)
        .values({ contactId, requestId, text, side })
        .onConflictDoNothing({ target: m.requestId })
        .returning({ id: m.id, createdAt: m.createdAt });
      if (!saved) {
        const [previous] = await tx.select().from(m).where(eq(m.requestId, requestId));
        if (
          !previous ||
          previous.contactId !== contactId ||
          previous.side !== side ||
          previous.text !== text
        )
          throw new InboxError(409, "Esse identificador já foi usado para outra mensagem.");
        return { contactId, contactName: contact.name, id: previous.id, duplicate: true };
      }
      await tx
        .update(c)
        .set({
          updatedAt: saved.createdAt,
          waitingSince: side === "agent" ? null : (contact.waitingSince ?? saved.createdAt),
          status: side === "client" && contact.status === "closed" ? "new" : contact.status,
        })
        .where(eq(c.id, contactId));
      return { contactId, contactName: contact.name, id: saved.id, duplicate: false };
    });
  }

  async function list(): Promise<Contact[]> {
    return db
      .select({
        id: c.id,
        name: c.name,
        phone: c.phone,
        status: c.status,
        updatedAt: c.updatedAt,
        waitingSince: c.waitingSince,
        lastText: sql<string>`(SELECT text FROM messages WHERE contact_id = contacts.id ORDER BY id DESC LIMIT 1)`,
        unread: sql<number>`(SELECT count(*)::int FROM messages WHERE contact_id = contacts.id AND side = 'client' AND id > contacts.last_read)`,
        intent: sql<
          string | null
        >`COALESCE((SELECT category FROM facts WHERE contact_id = contacts.id AND field = 'intencao' AND state = 'current' LIMIT 1), (SELECT report->>'category' FROM client_sheets WHERE contact_id = contacts.id))`,
        qualification: sql<
          number | null
        >`(SELECT (qualification->>'percent')::int FROM client_sheets WHERE contact_id = contacts.id AND (qualification->>'applies')::boolean)`,
        investment: sql<
          string | null
        >`(SELECT value FROM facts WHERE contact_id = contacts.id AND field = 'investimento' AND state = 'current' LIMIT 1)`,
      })
      .from(c)
      .orderBy(desc(c.updatedAt), asc(c.id));
  }
  async function history(id: string) {
    const rows = await db
      .select({ id: m.id, side: m.side, text: m.text, createdAt: m.createdAt })
      .from(m)
      .where(eq(m.contactId, id))
      .orderBy(asc(m.id));
    found(rows[0]);
    return rows;
  }
  async function context(id: string) {
    const rows = await db
      .select({ id: m.id, side: m.side, text: m.text })
      .from(m)
      .where(eq(m.contactId, id))
      .orderBy(desc(m.id))
      .limit(1);
    const through = found(rows[0]).id;
    const snapshot = await db
      .select({ id: m.id, text: m.text })
      .from(m)
      .where(and(eq(m.contactId, id), eq(m.side, "client"), lte(m.id, through)))
      .orderBy(desc(m.id))
      .limit(8);
    return { through, messages: snapshot.reverse() };
  }
  async function changeStatus(id: string, status: Status) {
    found(
      (
        await db
          .update(c)
          .set({ status, waitingSince: status === "closed" ? null : undefined })
          .where(eq(c.id, id))
          .returning({ id: c.id })
      )[0],
    );
  }
  async function read(id: string, through: number) {
    found(
      (
        await db
          .select({ id: m.id })
          .from(m)
          .where(and(eq(m.id, through), eq(m.contactId, id)))
      )[0],
    );
    const rows = await db
      .update(c)
      .set({ lastRead: through })
      .where(and(eq(c.id, id), lt(c.lastRead, through)))
      .returning({ id: c.id });
    return rows.length > 0;
  }
  return { deliver, list, history, changeStatus, read, context };
}
