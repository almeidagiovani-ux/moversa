import { createServer } from "vite";
import { listen } from "./start.ts";
const api = await listen(true);
try {
  const web = await createServer();
  api.server.once("close", () => void web.close());
  await web.listen();
  web.printUrls();
} catch (error) {
  await api.close();
  throw error;
}
