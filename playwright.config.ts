import { defineConfig } from "@playwright/test";
const port = Number(process.env.E2E_PORT ?? 4312);
const origin = "http://127.0.0.1:" + port;
export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  retries: 0,
  timeout: 25000,
  use: {
    baseURL: origin,
    storageState: {
      cookies: [],
      origins: [
        {
          origin,
          localStorage: [{ name: "moversa-tour", value: "explorar" }],
        },
      ],
    },
    reducedMotion: "reduce",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: "node --import tsx tests/browser/start.ts",
    url: origin + "/api/contacts",
    reuseExistingServer: false,
  },
});
