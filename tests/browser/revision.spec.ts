import { expect, test } from "@playwright/test";
import { createApp } from "../../server/app.ts";
import { connect } from "../../server/db/index.ts";
import { testUrl } from "../test-db.ts";
import { resolve } from "node:path";
import samples from "../../shared/samples.json" with { type: "json" };

const recording = samples[0]!;

for (const width of [360, 1440]) {
  test(
    "sem chaves, da primeira fala à evidência gravada em " + width + " px",
    async ({ page, context }) => {
      await page.setViewportSize({ width, height: 800 });
      const sim = await context.newPage();
      await sim.setViewportSize({ width, height: 800 });
      const uid = String(Date.now()).slice(-8);
      const name = "Demonstração " + uid;
      await page.goto("/");
      const providers = await page.request.get("/api/assistant");
      expect(await providers.json()).toEqual({ jev: false, openRouter: false });
      let requests = 0;
      page.on("request", (r) => {
        if (r.url().endsWith("/analysis")) requests++;
      });
      await sim.goto("/simulador");
      if (width < 850) await sim.getByRole("button", { name: /Explorar seis/ }).click();
      await sim.getByRole("button", { name: /Cozinha/ }).click();
      await sim.getByLabel("Nome do cliente").fill(name);
      await sim.getByLabel("Telefone com DDD").fill("219" + uid);
      await sim.getByRole("button", { name: "Abrir conversa" }).press("Enter");
      await sim.getByRole("button", { name: /Usar um pedido/ }).click();
      const text = sim.getByLabel("Mensagem do cliente");
      await expect(text).toHaveValue(recording.inputs[0]!);
      await text.press("Enter");
      await page.getByRole("button", { name: new RegExp(name) }).click();
      const toggle = page.getByRole("button", { name: /Hocus e Pocus/ });
      if (width < 1081) await toggle.click();
      await page.getByRole("button", { name: "Ver resposta gravada" }).press("Enter");
      await expect(page.getByText("Resposta gravada", { exact: true })).toBeVisible();
      await expect(page.getByText(recording.report.brief!.fluxo!.acao)).toHaveCount(0);
      await expect(page.getByRole("button", { name: /Ver na conversa/ })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.locator(".highlight")).toHaveText(new RegExp("cozinha planejada"));
      await expect(page.locator(".highlight")).toBeFocused();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      ).toBeTruthy();
      expect(requests).toBe(0);
      if (width < 1081) await toggle.click();
      await page.getByRole("button", { name: "Linha do tempo" }).click();
      const proposal = page.locator(".point").filter({ hasText: "Automação" }).first();
      await expect(proposal).toHaveAttribute("aria-expanded", "false");
      await proposal.press("Enter");
      await expect(
        page.locator(".event-body").getByText(recording.report.brief!.fluxo!.acao),
      ).toBeVisible();
      await page.getByRole("button", { name: "Ficha", exact: true }).click();
      if (width < 1081) await toggle.click();
      await text.fill("Mudei de ideia.");
      await text.press("Enter");
      await expect(page.getByRole("log")).toContainText("Mudei de ideia.");
      if (width < 1081) await toggle.click();
      await expect(page.getByText("Resposta gravada", { exact: true })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Usar rascunho" })).toHaveCount(0);
    },
  );
}
test("o nome inicial permanece nas duas abas quando um telefone é reutilizado", async ({
  page,
  request,
}) => {
  const uid = String(Date.now()).slice(-8),
    name = "Nome inicial " + uid,
    phone = "319" + uid;
  await request.post("/api/simulator/messages", {
    data: { name, phone, text: "Primeira mensagem", requestId: crypto.randomUUID() },
  });
  await page.goto("/simulador");
  await page.getByLabel("Nome do cliente").fill("Outro nome");
  await page.getByLabel("Telefone com DDD").fill("+55 " + phone);
  await page.getByRole("button", { name: "Abrir conversa" }).click();
  await page.getByLabel("Mensagem do cliente").fill("Segunda mensagem");
  await page.getByLabel("Mensagem do cliente").press("Enter");
  await expect(page.locator(".device-top")).toContainText(name);
  await page.reload();
  await expect(page.locator(".device-top")).toContainText(name);
  const crm = await page.context().newPage();
  await crm.goto("/");
  await crm.getByRole("button", { name: new RegExp(name) }).click();
  await expect(crm.locator(".chat-top")).toContainText(name);
  await expect(crm.locator(".bubble")).toHaveCount(2);
});
test("Hocus usa o ID correto após ocultar telefone, e-mail e link", async ({ page }) => {
  const db = connect(testUrl());
  let sent = "";
  const app = await createApp({
    db,
    assets: resolve("dist"),
    keys: {
      TYPESAFE_API_KEY: "test",
      TYPESAFE_MODEL: "test",
      OPENROUTER_API_KEY: "",
      OPENROUTER_MODEL: "",
    },
    fetcher: async (_, init) => {
      sent = JSON.parse(String(init?.body)).state;
      return Response.json({
        answers: {
          assunto: { type: "choice", choice: "orcamento", confidence: 0.819 },
          suficiente: { type: "noul", noul: 0.971 },
          evidencia: { type: "choice", choice: "fala1", confidence: 0.637 },
        },
      });
    },
  });
  try {
    const url = await app.listen({ host: "127.0.0.1", port: 0 });
    const uid = String(Date.now()).slice(-8);
    const payload = { phone: "419" + uid, name: "Origem " + uid };
    const send = (text: string) =>
      page.request.post(url + "/api/simulator/messages", {
        data: { ...payload, text, requestId: crypto.randomUUID() },
      });
    const r = await send(
      "Quero orçamento, me liga no (19) 90000-0000 ou teste@example.org https://example.org/projeto",
    );
    const { id } = await r.json();
    await send(
      "Quero orçamento, me liga no (19) 90000-0001 ou teste2@example.org https://example.org/outro",
    );
    // Este servidor usa outra porta, então a escolha do guia precisa ser registrada aqui também.
    await page.addInitScript(() => localStorage.setItem("moversa-tour", "explorar"));
    await page.goto(url);
    await page.getByRole("button", { name: new RegExp(payload.name) }).click();
    const response = page.waitForResponse((r) => r.url().endsWith("/analysis"));
    await page.getByRole("button", { name: "Analisar conversa" }).click();
    const report = await (await response).json();
    expect(report.evidenceId).toBe(id);
    expect(report).not.toHaveProperty("evidence");
    expect(sent).not.toMatch(/90000|example.org|https:/);
    expect(JSON.parse(sent).fala1).toBe(JSON.parse(sent).fala2);
    await expect(page.locator(".signals meter")).toHaveCount(3);
    expect(
      await page
        .locator(".signals meter")
        .evaluateAll((bars) => bars.map((el) => (el as HTMLMeterElement).value)),
    ).toEqual([0.971, 0.819, 0.637]);
    await expect(page.locator(".seal")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator(".verdict")).not.toContainText(
      /Medição|Pós-venda|Andamento|probabilidade|chance/i,
    );
    await page.locator(".seal").press("Enter");
    await page.getByRole("button", { name: /Ver na conversa/ }).press("Enter");
    await expect(page.locator(".highlight")).toHaveId("message-" + id);
    await expect(page.locator(".highlight")).toBeFocused();
  } finally {
    await app.close();
    await db.$client.end();
  }
});
