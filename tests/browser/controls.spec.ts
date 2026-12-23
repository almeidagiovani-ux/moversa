import { test, expect, type APIRequestContext } from "@playwright/test";
import { scenarios } from "../../web/scenarios";
import { standard } from "../../shared/qualificacao";

async function setup(request: APIRequestContext) {
  const user = {
    name: "Teste de controles",
    phone: "359" + crypto.randomUUID().replace(/\D/g, "").padEnd(8, "0").slice(-8),
  };
  const scene = scenarios.find((s) => s.room === "Lavanderia")!;
  let contactId = "";
  for (const text of [scene.opening, scene.followUp]) {
    const res = await request.post("/api/simulator/messages", {
      data: { ...user, text, requestId: crypto.randomUUID() },
    });
    expect(res.status()).toBe(201);
    contactId = (await res.json()).contactId;
  }
  return "/#atendimento/" + contactId;
}

for (const width of [360, 1440]) {
  test(
    "botões e seções preservam a resposta do atendente · " + width,
    async ({ page, request }) => {
      await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
      await page.goto(await setup(request));
      const draft = page.getByLabel("Resposta ao cliente");
      const greeting = "Bom dia, vamos montar um orçamento.";
      await draft.fill(greeting);
      const panel = page.getByLabel("Assistentes");
      if (width === 360) await panel.getByRole("button", { name: /Hocus e Pocus/ }).click();
      const hocus = panel.getByRole("button", { name: /Hocus.*Sistema 1/ });
      const pocus = panel.getByRole("button", { name: /Pocus.*Sistema 2/ });
      await expect(hocus).toHaveAttribute("aria-expanded", "false");
      await hocus.press("Space");
      await expect(panel.locator(".signals")).toBeVisible();
      await hocus.press("Space");
      await expect(panel.locator(".signals")).toBeHidden();
      await expect(panel.locator(".qualification")).toBeVisible();
      await pocus.click();
      await expect(panel.locator(".qualification")).toBeHidden();
      await expect(hocus).toHaveAttribute("aria-expanded", "false");
      await pocus.press("Enter");
      const explain = panel.getByRole("button", { name: "Como cheguei aqui" });
      await panel.locator(".qualification").press("Enter");
      await expect(explain).toBeFocused();
      await expect(explain).toHaveAttribute("aria-expanded", "true");
      await expect(explain).toBeInViewport({ ratio: 0.98 });
      await explain.press("Space");
      await expect(explain).toHaveAttribute("aria-expanded", "false");
      const buttons = panel.getByRole("group", { name: "Perguntas para o rascunho" });
      const cidade = buttons.getByRole("button", { name: "Cidade" });
      const prazo = buttons.getByRole("button", { name: "Prazo" });
      await cidade.click();
      await prazo.press("Enter");
      await expect(draft).toHaveValue([greeting, standard.cidade[1], standard.prazo[1]].join("\n"));
      await panel.getByRole("button", { name: "Linha do tempo" }).click();
      await expect(panel.locator(".timeline .point").first()).toBeVisible();
      await panel.getByRole("button", { name: "Ficha", exact: true }).click();
      await expect(hocus).toHaveAttribute("aria-expanded", "false");
      await expect(cidade).toHaveAttribute("aria-pressed", "true");
      await cidade.press("Space");
      await expect(draft).toHaveValue([greeting, standard.prazo[1]].join("\n"));
      await prazo.click();
      await expect(draft).toHaveValue(greeting);
      await panel.getByRole("button", { name: "Ver resposta gravada" }).press("Enter");
      await expect(hocus).toHaveAttribute("aria-expanded", "true");
      await expect(panel.locator(".evidence").first()).toBeFocused();
      for (const key of [".history", ".plan", ".draft-preview"]) {
        const item = panel.locator(key);
        const toggle = item.locator("summary");
        await expect(item.locator(".disclosure-body")).toBeHidden();
        await toggle.press("Enter");
        await expect(item.locator(".disclosure-body")).toBeVisible();
        await expect(toggle).toBeFocused();
        expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        if (key === ".draft-preview") {
          await expect(item.getByRole("button", { name: "Usar rascunho" })).toBeDisabled();
          await expect(item.getByRole("button", { name: "Usar rascunho" })).toBeInViewport();
        }
        await toggle.press("Space");
        await expect(item.locator(".disclosure-body")).toBeHidden();
      }
      const rerun = panel.getByRole("button", { name: "Reanalisar do zero" });
      await rerun.press("Enter");
      await expect(panel.getByText("Gravação reaplicada")).toBeVisible();
      await expect(rerun).toBeFocused();
      await expect(draft).toHaveValue(greeting);
      await expect(page.locator(".bubble")).toHaveCount(2);
      expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    },
  );
}

test("pontuação solta vira orientação útil, e o botão de análise evita duplicação e permite tentar novamente", async ({
  request,
  page,
}) => {
  const target = await setup(request);
  await page.route("**/sheet", async (r) => {
    const response = await r.fetch();
    const sheet = await response.json();
    sheet.report.brief.proximoPasso = ".";
    sheet.report.brief.resposta = "...";
    await r.fulfill({ response, json: sheet });
  });
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/analysis", async (r) => {
    calls++;
    if (calls === 1) {
      await gate;
      await r.fulfill({ status: 503, json: { error: "Serviço indisponível." } });
    } else await r.continue();
  });
  await page.goto(target);
  await page.locator(".plan summary").click();
  await expect(page.locator(".plan p")).toContainText("A análise não trouxe uma orientação");
  await page.locator(".review summary").click();
  await expect(page.locator(".review .action")).toHaveCount(0);
  const retry = page.locator(".recheck");
  await retry.click();
  try {
    await expect(retry).toHaveAttribute("aria-disabled", "true");
    await retry.press("Enter");
    await expect.poll(() => calls).toBe(1);
  } finally {
    release();
  }
  await expect(page.getByRole("alert")).toContainText("Serviço indisponível");
  await retry.click();
  await expect(page.getByText("Gravação reaplicada")).toBeVisible();
  expect(calls).toBe(2);
  await expect(page.locator(".bubble")).toHaveCount(2);
});
