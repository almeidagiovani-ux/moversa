import { testUrl } from "../test-db.ts";
import { connect, migrateDB } from "../../server/db/index.ts";
import { createApp } from "../../server/app.ts";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { sql } from "drizzle-orm";
const db = connect(testUrl());
// Cada rodada do navegador começa do banco de teste limpo, para não depender de conversas antigas.
await db.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
await db.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`);
await db.execute(sql`CREATE SCHEMA public`);
await migrateDB(db);
execFileSync(process.execPath, ["--import", "tsx", "scripts/seed.ts"], {
  env: { ...process.env, DATABASE_URL: testUrl(), TYPESAFE_API_KEY: "", OPENROUTER_API_KEY: "" },
  stdio: "ignore",
});
const app = await createApp({
  db,
  assets: resolve("dist"),
  keys: { TYPESAFE_API_KEY: "", TYPESAFE_MODEL: "", OPENROUTER_API_KEY: "", OPENROUTER_MODEL: "" },
});
await app.listen({ port: Number(process.env.E2E_PORT ?? 4312), host: "127.0.0.1" });
