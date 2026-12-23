import { defineConfig, loadEnv } from "vite";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const { PORT } = loadEnv(mode, process.cwd(), "PORT");
  const target = "http://127.0.0.1:" + (PORT ?? 4310);
  return {
    root: "web",
    plugins: [react(), tailwind()],
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      fs: { allow: ["web", "shared", "node_modules"].map((dir) => resolve(dir)) },
      proxy: { "/api/": { target }, "/socket.io/": { target, ws: true } },
    },
    build: { outDir: "../dist", emptyOutDir: true },
  };
});
