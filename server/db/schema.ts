import {
  pgTable,
  pgEnum,
  integer,
  uuid,
  varchar,
  text,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { statuses } from "../../shared/chat.ts";
export const status = pgEnum("contact_status", statuses);
export const contacts = pgTable("contacts", {
  id: uuid().defaultRandom().primaryKey(),
  phone: varchar({ length: 14 }).notNull().unique(),
  name: varchar({ length: 80 }).notNull(),
  status: status().notNull().default("new"),
  lastRead: integer("last_read").notNull().default(0),
  waitingSince: timestamp("waiting_since", { withTimezone: true, mode: "string" }),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull().defaultNow(),
});
export const messages = pgTable(
  "messages",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    requestId: uuid("request_id").unique().notNull(),
    contactId: uuid("contact_id")
      .references(() => contacts.id)
      .notNull(),
    text: text().notNull(),
    side: varchar({ length: 6, enum: ["client", "agent"] }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("messages_thread").on(t.contactId, t.id)],
);
