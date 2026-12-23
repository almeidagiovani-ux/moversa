import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const overflow = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
for (const width of [360, 1440]) {
  test("Do simulador à resposta, em " + width + " px", async ({ page: crm, context }) => {
    const sim = await context.newPage();
    for (const page of [sim, crm])
      await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
    const uid = String(Date.now()).slice(-8);
    const name = "Clara " + uid;
    await crm.goto("/");
    await expect(crm.getByText("Conectado")).toBeAttached();
    await crm.getByRole("searchbox").fill(name);
    await sim.goto("/simulador");
    await button(sim, "Abrir conversa").click();
    await expect(sim.getByLabel("Nome do cliente")).toBeFocused();
    await sim.getByLabel("Nome do cliente").fill(name);
    await sim.getByLabel("Telefone com DDD").fill("199" + uid);
    await sim.getByLabel("Telefone com DDD").press("Enter");
    await button(sim, /Usar um pedido/).click();
    await sim.getByLabel("Mensagem do cliente").press("Enter");
    await expect(button(crm, new RegExp(name))).toBeVisible();
    await button(crm, /Aguardando$/)
      .first()
      .click();
    await button(crm, new RegExp(name)).press("Enter");
    await expect(crm.getByRole("log")).toContainText("R$ 25 mil");
    if (width < 1081) await button(crm, /Hocus e Pocus/).click();
    await expect(button(crm, "Ver resposta gravada")).toBeVisible();
    if (width < 1081) await button(crm, /Hocus e Pocus/).click();
    await crm.getByRole("combobox").selectOption("serving");
    await expect(crm.getByRole("combobox")).toHaveValue("serving");
    const input = crm.getByLabel("Resposta ao cliente");
    await input.fill("Pode enviar a planta?");
    await input.press("Enter");
    await expect(sim.getByRole("log")).toContainText("Pode enviar a planta?");
    await expect(input).toBeFocused();
    await expect(button(crm, new RegExp(name))).toHaveCount(0);
    await overflow(sim);
    await overflow(crm);
    await crm.getByRole("combobox").selectOption("closed");
    await expect(crm.getByRole("combobox")).toHaveValue("closed");
    await sim.reload();
    await expect(sim.getByRole("log")).toContainText("Pode enviar a planta?");
    await sim.getByLabel("Mensagem do cliente").fill("Sim!");
    await sim.getByLabel("Mensagem do cliente").press("Enter");
    await expect(crm.getByRole("combobox")).toHaveValue("new");
    await expect(crm.getByRole("log")).toContainText("Sim!");
    if (width <= 720) await button(crm, "Voltar à fila").click();
    await expect(button(crm, new RegExp(name))).toBeVisible();
    await overflow(crm);
  });
}
test("Hocus aponta a fala, Pocus sugere o fluxo e o envio exige revisão", async ({
  page,
  request,
}) => {
  const uid = String(Date.now()).slice(-8);
  const name = "Laura " + uid;
  const text = "Quero um orçamento com limite de R$ 25 mil. Telefone (19) 90000-0000.";
  const message = { phone: "119" + uid, name, text, requestId: crypto.randomUUID() };
  const response = await request.post("/api/simulator/messages", { data: message });
  const { id } = await response.json();
  await page.route("**/api/assistant", (route) =>
    route.fulfill({ json: { jev: true, openRouter: true } }),
  );
  let calls = 0;
  await page.route("**/timeline", (route) =>
    route.fulfill({
      json: [
        {
          id: 1,
          messageId: id,
          kind: "automation",
          actor: "ia",
          state: "sugerida",
          createdAt: new Date().toISOString(),
          payload: {
            flow: {
              gatilho: "Ao receber a planta",
              acao: "Acionar projetista",
              parada: "Se faltar uma medida",
              requerArquivoRecebido: false,
            },
            needs: [],
          },
        },
      ],
    }),
  );
  async function checkProposal() {
    await button(page, "Linha do tempo").click();
    const point = page.locator(".point").filter({ hasText: "Automação" });
    await expect(point).toHaveAttribute("aria-expanded", "false");
    await point.press("Enter");
    await expect(page.locator(".event-body").getByText("Acionar projetista")).toBeVisible();
    await page.getByRole("button", { name: "Ficha", exact: true }).click();
  }
  await page.route("**/analysis", (route) => {
    calls++;
    return route.fulfill({
      json: {
        through: id,
        category: "orcamento",
        evidenceId: id,
        budgetId: id,
        jev: "ok",
        openRouter: "ok",
        brief: {
          resumo: "Orçamento para o projeto.",
          orcamento: "R$ 25 mil",
          prazo: null,
          proximoPasso: "Pedir a planta.",
          resposta: "Pode enviar a planta?",
          fluxo: {
            gatilho: "Ao receber a planta",
            acao: "Acionar projetista",
            requerArquivoRecebido: true,
            parada: "Se faltar uma medida",
          },
        },
      },
    });
  });
  await page.goto("/");
  await button(page, new RegExp(name)).click();
  await expect(button(page, "Analisar conversa")).toBeVisible();
  expect(calls).toBe(0);
  await button(page, "Analisar conversa").click();
  await checkProposal();
  await page.locator(".seal").press("Enter");
  await button(page, /Ver na conversa/).press("Enter");
  await expect(page.locator(".highlight")).toContainText("R$ 25 mil");
  await expect(page.locator(".highlight")).toBeFocused();
  await expect(page.locator(".highlight")).toHaveId("message-" + id);
  expect(
    await page.evaluate(
      () =>
        document.getElementById("analysis")!.getBoundingClientRect().bottom <=
        document.querySelector(".review")!.getBoundingClientRect().top,
    ),
  ).toBe(true);
  await page.locator(".review summary").click();
  await button(page, "Usar rascunho").click();
  await expect(page.getByLabel("Resposta ao cliente")).toHaveValue("Pode enviar a planta?");
  await expect(page.locator(".bubble")).toHaveCount(1);
  await page.setViewportSize({ width: 360, height: 740 });
  await button(page, "Voltar à fila").click();
  await expect(button(page, new RegExp(name))).toContainText("Rascunho");
  await button(page, new RegExp(name)).click();
  await button(page, /Hocus e Pocus/).click();
  await checkProposal();
  await page.getByLabel("Resposta ao cliente").focus();
  await expect(button(page, /Hocus e Pocus/)).toHaveAttribute("aria-expanded", "false");
  await page.setViewportSize({ width: 360, height: 410 });
  await expect(page.getByLabel("Resposta ao cliente")).toBeInViewport();
  await expect(button(page, "Enviar mensagem")).toBeInViewport();
  await page.setViewportSize({ width: 1440, height: 900 });
  await request.post("/api/simulator/messages", {
    data: { ...message, requestId: crypto.randomUUID(), text: "Já fiz as medidas." },
  });
  await expect(page.getByText(/Há novas mensagens/)).toBeVisible();
  await expect(page.getByLabel("Resposta ao cliente")).toHaveValue("Pode enviar a planta?");
  expect(calls).toBe(1);
});

test("um envio gravado sem retorno pode ser repetido sem duplicar", async ({ page }) => {
  const uid = String(Date.now()).slice(-8);
  await page.goto("/simulador");
  await page.getByLabel("Nome do cliente").fill("Teste " + uid);
  await page.getByLabel("Telefone com DDD").fill("119" + uid);
  await button(page, "Abrir conversa").click();
  const field = page.getByLabel("Mensagem do cliente");
  await field.fill("Consultar prazo de entrega.");
  await page.route(
    "**/simulator/messages",
    async (route) => {
      const stored = await route.fetch();
      expect(stored.status()).toBe(201);
      await route.abort("failed");
    },
    { times: 1 },
  );
  await field.press("Enter");
  await expect(page.getByRole("alert")).toContainText("O texto foi mantido");
  await expect(field).toHaveValue("Consultar prazo de entrega.");
  await field.fill("Consultar prazo de entrega atualizado.");
  const conflict = page.waitForResponse((r) => r.url().endsWith("/simulator/messages"));
  await field.press("Enter");
  expect((await conflict).status()).toBe(409);
  await expect(field).toHaveValue("Consultar prazo de entrega atualizado.");
  await button(page, "Restaurar texto original").click();
  await button(page, "Tentar enviar novamente").click();
  await expect(page.locator(".bubble")).toHaveCount(1);
  await expect(field).toHaveValue("");
});

test("a reconexão recupera eventos perdidos enquanto a aba estava fora do ar", async ({
  page,
  request,
}) => {
  const uid = String(Date.now()).slice(-8);
  const name = "Sofia " + uid;
  const payload = {
    name,
    phone: "199" + uid,
    text: "Agendar medição",
    requestId: crypto.randomUUID(),
  };
  await request.post("/api/simulator/messages", { data: payload });
  await page.goto("/");
  await button(page, new RegExp(name)).click();
  await expect(page.getByRole("log")).toContainText("Agendar medição");
  await expect(page.getByText("Conectado")).toBeVisible();
  await page.context().setOffline(true);
  await expect(page.getByText("Reconectando")).toBeVisible({ timeout: 8000 });
  await request.post("/api/simulator/messages", {
    data: { ...payload, text: "Na sexta.", requestId: crypto.randomUUID() },
  });
  await page.context().setOffline(false);
  await expect(page.getByRole("log")).toContainText("Na sexta.", { timeout: 10000 });
});
