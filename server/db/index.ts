import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { fileURLToPath } from "node:url";
export function connect(url: string) {
  const client = postgres(url, { max: 8, connect_timeout: 4, onnotice: () => {} });
  return drizzle(client);
}
export type Database = ReturnType<typeof connect>;
export async function migrateDB(db: Database) {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL("../../drizzle/", import.meta.url)),
  });
}
