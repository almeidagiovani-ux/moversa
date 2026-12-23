import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";
import { settings } from "./config.ts";
import { connect } from "./db/index.ts";

export async function listen(dev = false) {
  const db = connect(settings.DATABASE_URL);
  try {
    await db.execute(
      "select contacts.waiting_since from contacts, messages, client_sheets, facts, deals,timeline_events limit 0",
    );
    const app = await createApp({
      db,
      keys: settings,
      assets: dev ? undefined : fileURLToPath(new URL("../dist/", import.meta.url)),
    });
    app.addHook("onClose", async () => db.$client.end());
    const url = await app.listen({
      port: settings.PORT,
      host: settings.CONTAINER === "yes" ? "0.0.0.0" : "127.0.0.1",
    });
    console.log("Moversa · " + url);
    for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => void app.close());
    return app;
  } catch {
    await db.$client.end();
    console.error("Confira a porta, o PostgreSQL, a migração e o build da interface.");
    process.exit(1);
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await listen();
