import { settings } from "./config.ts";
import { connect, migrateDB } from "./db/index.ts";
const db = connect(settings.DATABASE_URL);
try {
  await migrateDB(db);
  console.log("Banco atualizado.");
} catch {
  console.error(
    "Falha na migração. Confira o PostgreSQL, a URL local e as permissões de criação de tabelas.",
  );
  process.exitCode = 1;
} finally {
  await db.$client.end();
}
