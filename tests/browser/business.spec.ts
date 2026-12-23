import { test, expect, type Page, type APIRequestContext } from "@playwright/test";
import { scenarios } from "../../web/scenarios";
function client() {
  const number = crypto.randomUUID().replace(/\D/g, "").padEnd(8, "0").slice(-8);
  return { name: "Cliente " + number, phone: "279" + number };
}
async function send(request: APIRequestContext, user: ReturnType<typeof client>, text: string) {
  const res = await request.post("/api/simulator/messages", {
    data: { ...user, text, requestId: crypto.randomUUID() },
  });
  expect(res.status()).toBe(201);
  return res.json();
}
async function file(page: Page) {
  if (page.viewportSize()!.width < 1081)
    await page.getByRole("button", { name: /Hocus e Pocus/ }).click();
  return page.getByRole("region", { name: "Ficha do cliente" });
}
const mobile = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
test("qualificação e retomada preservam o rascunho e não enviam mensagens", async ({
  page,
  request,
}) => {
  const who = client();
  const s = scenarios.find((item) => item.room === "Lavanderia")!;
  const { contactId } = await send(request, who, s.opening);
  await page.goto("/#atendimento/" + contactId);
  await page.getByLabel("Resposta ao cliente").fill("Texto já escrito");
  await page.getByRole("button", { name: "Criar negócio" }).click();
  await page.getByRole("button", { name: "Confirmar negócio" }).click();
  await page.route("**/api/deals", async (route) => {
    const response = await route.fetch();
    const deals = await response.json();
    for (const deal of deals) {
      if (deal.contactId === contactId) {
        deal.lastClientAt = new Date(Date.now() - 5 * 86400000 - 3600000).toISOString();
        deal.coldDays = 5;
      }
    }
    await route.fulfill({ response, json: deals });
  });
  await page.getByRole("link", { name: "Ver negócio" }).click();
  const card = page.getByRole("article", { name: who.name });
  await expect(card.locator(".deal-qualification")).toBeVisible();
  await expect(card.locator(".deal-questions button")).toHaveCount(2);
  await expect(card).toContainText("Esfriando há 5 dias");
  for (const width of [320, 360, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await card.evaluate((element) => element.getBoundingClientRect().height)).toBeLessThan(
      310,
    );
  }
  await card.locator(".deal-questions button").first().click();
  await expect(page.getByLabel("Resposta ao cliente")).toHaveValue(/Texto já escrito\n/);
  await page.evaluate(() => {
    location.hash = "#negocios";
  });
  let sent = 0;
  page.on("request", (req) => {
    if (req.method() === "POST" && req.url().includes("/messages")) sent++;
  });
  await card.getByRole("button", { name: "Retomar conversa" }).click();
  await expect(page.getByLabel("Resposta ao cliente")).toHaveValue(
    /Texto já escrito[\s\S]*Retomando /,
  );
  await page.screenshot({ path: "docs/preview/retomada-1-4.png" });
  expect(sent).toBe(0);
});
for (const width of [360, 1440]) {
  test(
    "do pedido à ficha persistida, ao cartão e à fala por teclado · " + width,
    async ({ page, context, request }) => {
      await page.setViewportSize({ width, height: 800 });
      const who = client();
      const sample = scenarios.find((s) => s.room === "Lavanderia")!;
      const sim = await context.newPage();
      await sim.goto("/simulador");
      await sim.getByLabel("Nome do cliente").fill(who.name);
      await sim.getByLabel("Telefone com DDD").fill(who.phone);
      await sim.getByRole("button", { name: "Abrir conversa" }).click();
      const input = sim.getByLabel("Mensagem do cliente");
      await input.fill(sample.opening);
      await input.press("Enter");
      await page.goto("/");
      await page.getByRole("button", { name: new RegExp(who.name) }).click();
      const profile = await file(page);
      await expect(profile.locator(".quote").filter({ hasText: "Investimento" })).toContainText(
        "R$ 8 mil",
      );
      await page.getByLabel("Resposta ao cliente").fill("Pode confirmar esse valor?");
      await page.getByLabel("Resposta ao cliente").press("Enter");
      await expect(sim.getByRole("log")).toContainText("Pode confirmar");
      if (width === 360) await file(page);
      await expect(profile).toContainText("R$ 8 mil");
      await expect(page.getByText(/Há novas mensagens/)).toHaveCount(0);
      await page.reload();
      await file(page);
      await expect(profile).toContainText("R$ 8 mil");
      const draft = page.getByLabel("Resposta ao cliente");
      await draft.fill("Rascunho em revisão");
      if (width === 360) await file(page);
      await input.fill(sample.followUp);
      await input.press("Enter");
      await expect(
        profile.locator(":scope > .quote").filter({ hasText: "Investimento" }),
      ).toContainText("R$ 6 mil");
      await expect(draft).toHaveValue("Rascunho em revisão");
      await profile.getByText("Histórico da ficha").click();
      await expect(profile.locator(".history")).toContainText("R$ 8 mil");
      const tab = await context.newPage();
      await tab.goto("/#negocios");
      await expect(tab.getByText("Conectado")).toBeAttached();
      const other = tab.getByRole("article", { name: who.name });
      await expect(other).toHaveCount(0);
      await profile.getByRole("button", { name: "Criar negócio" }).press("Enter");
      await expect(
        page.getByRole("dialog").getByLabel("Investimento", { exact: true }),
      ).toHaveValue("R$ 6 mil");
      await page.getByRole("button", { name: "Confirmar negócio" }).press("Enter");
      await expect(other).toBeVisible();
      await profile.getByRole("link", { name: "Ver negócio" }).click();
      const card = page.getByRole("article", { name: who.name });
      await expect(card).toBeVisible();
      const patches: string[] = [];
      page.on("request", (req) => {
        if (req.method() === "PATCH" && req.url().includes("/api/deals/")) patches.push(req.url());
      });
      await card.getByRole("combobox").focus();
      await card.getByRole("combobox").press("ArrowDown");
      await card.getByRole("combobox").press("ArrowDown");
      expect(patches).toEqual([]);
      await card.getByRole("combobox").press("Escape");
      await expect(card.getByRole("combobox")).toHaveValue("Lead");
      await card.getByRole("combobox").selectOption("Qualificado");
      await card.getByRole("button", { name: "Aplicar" }).click();
      await expect(other.getByRole("combobox")).toHaveValue("Qualificado");
      await expect(card).toBeFocused();
      await expect(card).toBeInViewport();
      if (width === 360) {
        const right = page.getByRole("button", { name: "Próximas etapas" });
        await right.press("Enter");
        await expect(page.getByRole("region", { name: "Medição", exact: true })).toBeInViewport();
        await page.getByRole("button", { name: "Etapas anteriores" }).press("Enter");
        await expect(card).toBeInViewport();
      }
      await mobile(page);
      await card.getByRole("link", { name: /Investimento/ }).press("Enter");
      await expect(page.locator(".highlight")).toBeFocused();
      await expect(page.locator(".highlight")).toContainText(sample.followUp);
      await expect(draft).toHaveValue("Rascunho em revisão");
      await mobile(page);
      await send(request, who, "Obrigado.");
    },
  );
}
test("Banheiro e Escritório ficam no atendimento sem botão comercial", async ({
  page,
  request,
}) => {
  for (const s of scenarios.filter((s) => ["Banheiro", "Escritório"].includes(s.room))) {
    const { contactId } = await send(request, client(), s.opening);
    await page.goto("/#atendimento/" + contactId);
    await expect(page.locator(".client-file")).toContainText("Este pedido fica no Atendimento");
    await expect(page.getByRole("button", { name: "Criar negócio" })).toHaveCount(0);
  }
});
test("manual sem chaves, medição até Ganho, textos longos e dimensões adaptáveis", async ({
  page,
  request,
}) => {
  const who = client();
  const { contactId } = await send(request, who, "Preciso de uma visita para medir a sala.");
  await page.goto("/#atendimento/" + contactId);
  await page.getByRole("button", { name: "Preencher ficha" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tipo de pedido").selectOption("medicao");
  await dialog
    .getByLabel("Próximo passo", { exact: true })
    .fill("Conferir a disponibilidade para a próxima visita. ".repeat(6));
  const longText = "Descrição detalhada do projeto. ".repeat(10).trim();
  await dialog.getByLabel("Resumo", { exact: true }).fill(longText);
  await page.getByRole("button", { name: "Salvar ficha" }).click();
  await page.getByRole("button", { name: "Criar negócio" }).click();
  await page.getByRole("button", { name: "Confirmar negócio" }).click();
  await page.getByRole("link", { name: "Ver negócio" }).click();
  const card = page.getByRole("article", { name: who.name });
  await expect(card).toBeVisible();
  for (const width of [320, 360, 390, 600, 768, 1024, 1280, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: width > 1000 ? 720 : 800 });
    await mobile(page);
    await expect(card.locator(".resumo")).toHaveCount(0);
    const height = await card.evaluate((c) => c.getBoundingClientRect().height);
    expect(height).toBeLessThan(310);
    await card.getByRole("button", { name: /Ver detalhes/ }).press("Enter");
    await expect(card.locator(".resumo")).toContainText(longText);
    expect(await card.evaluate((c) => c.scrollWidth <= c.clientWidth)).toBe(true);
    await card.getByRole("button", { name: /Recolher detalhes/ }).press("Enter");
  }
  await card.getByRole("combobox").selectOption("Ganho");
  await card.getByRole("button", { name: "Aplicar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
  await expect(card.getByRole("combobox")).toBeVisible();
  await card.getByRole("button", { name: "Aplicar" }).click();
  await page.getByRole("button", { name: "Confirmar ganho" }).click();
  await expect(card).toContainText("Negócio ganho");
  await card.getByRole("link", { name: who.name }).click();
  await expect(page.getByLabel("Status do atendimento")).toHaveValue("new");
});
test("cartão fixo até aceite de sugestão e perda por motivo rápido", async ({ page, request }) => {
  const who = client();
  const s = scenarios.find((i) => i.room === "Lavanderia")!;
  const { contactId } = await send(request, who, s.opening);
  await page.goto("/#atendimento/" + contactId);
  await page.getByRole("button", { name: "Criar negócio" }).click();
  await page.getByRole("button", { name: "Confirmar negócio" }).click();
  await page.getByRole("link", { name: "Ver negócio" }).click();
  const card = page.getByRole("article", { name: who.name });
  await expect(card).toBeVisible();
  await send(request, who, s.followUp);
  await card.locator(".proposals summary").click();
  await expect(card.locator(".investimento")).toContainText("R$ 8 mil");
  await card
    .locator(".proposals>div")
    .filter({ hasText: "Investimento" })
    .getByRole("button", { name: "Aceitar" })
    .click();
  await expect(card.locator(".investimento")).toContainText("R$ 6 mil");
  await card.getByRole("combobox").selectOption("Perdido");
  await card.getByRole("button", { name: "Aplicar" }).click();
  const confirm = page.getByRole("button", { name: "Confirmar perda" });
  await expect(confirm).toBeDisabled();
  await page.getByRole("button", { name: "Outro" }).click();
  await expect(confirm).toBeDisabled();
  await page.getByRole("button", { name: "Sem resposta" }).click();
  await confirm.press("Enter");
  await expect(card.locator(".closed-note")).toHaveText("Sem resposta");
});
