import { expect, test } from "@playwright/test";
import { tour } from "../../shared/tour";

test.use({ storageState: { cookies: [], origins: [] } });
test("escolhe lente, troca sem sair do passo e navega sem gravações", async ({ page }) => {
  const writes: string[] = [];
  page.on("request", (request) => {
    if (
      ["POST", "PATCH", "PUT", "DELETE"].includes(request.method()) &&
      request.url().includes("/api/")
    )
      writes.push(request.url());
  });
  await page.goto("/");
  const guide = page.getByRole("dialog");
  await expect(guide.getByRole("button", { name: "Visão de negócio" })).toBeVisible();
  await page.screenshot({ path: "docs/preview/tour-boas-vindas.png" });
  await guide.getByRole("button", { name: "Visão de negócio" }).click();
  await expect(guide).toContainText("Passo 1 de");
  await guide.getByRole("button", { name: "Tecnologia", exact: true }).click();
  await expect(guide).toContainText("Passo 1 de");
  await expect(guide.getByRole("img", { name: /Socket.IO/ })).toBeVisible();
  await guide.getByRole("button", { name: "Capítulos" }).click();
  await page.screenshot({ path: "docs/preview/tour-capitulos.png" });
  await guide.getByRole("button", { name: "Capítulos" }).click();
  await page.keyboard.press("ArrowRight");
  await expect(guide).toContainText("Passo 2 de");
  await page.keyboard.press("t");
  await expect(guide.getByRole("button", { name: "Negócio", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("ArrowLeft");
  await expect(guide).toContainText("Passo 1 de");
  await page.keyboard.press("Escape");
  await expect(guide).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Guia" }).click();
  await expect(page.getByRole("dialog").getByText("Conheça o Moversa")).toBeVisible();
  expect(writes).toEqual([]);
});

test("percorre as âncoras e preserva a lente entre telas", async ({ page }) => {
  // Sete percursos completos, inclusive em bancos de teste com histórico extenso.
  test.setTimeout(600_000);
  const writes: string[] = [];
  page.on("request", (request) => {
    if (
      ["POST", "PATCH", "PUT", "DELETE"].includes(request.method()) &&
      request.url().includes("/api/")
    )
      writes.push(request.url());
  });
  const problems: string[] = [];
  for (const [width, lens] of [
    [320, "negocio"],
    [360, "tecnologia"],
    [360, "negocio"],
    [720, "tecnologia"],
    [1440, "tecnologia"],
    [1440, "negocio"],
    [1920, "negocio"],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/?guia=" + lens);
    for (let index = 0; index < tour.length; index++) {
      await expect(page.getByRole("dialog")).toContainText(`Passo ${index + 1} de ${tour.length}`);
      await expect(
        page.getByRole("button", {
          name: lens === "negocio" ? "Negócio" : "Tecnologia",
          exact: true,
        }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".tour-kicker[aria-live=polite]")).toHaveCount(1);
      if (tour[index]!.alvo) {
        await expect
          .poll(async () => page.locator(`.tour-spot[data-step="${tour[index]!.id}"]`).count(), {
            timeout: 4000,
          })
          .toBe(1)
          .catch(() => problems.push(tour[index]!.id));
        const spot = await page.locator(`.tour-spot[data-step="${tour[index]!.id}"]`).boundingBox();
        if (spot && (spot.width < 1 || spot.height < 1))
          problems.push(tour[index]!.id + " não visível em " + width);
        const dialog = await page.getByRole("dialog").boundingBox();
        if (
          spot &&
          dialog &&
          spot.x < dialog.x + dialog.width &&
          spot.x + spot.width > dialog.x &&
          spot.y < dialog.y + dialog.height &&
          spot.y + spot.height > dialog.y
        )
          problems.push(tour[index]!.id + " sobreposto em " + width);
        if (tour[index]!.id === "hocus-conceito" && (width === 360 || width === 1440))
          await page.screenshot({ path: `docs/preview/tour-${lens}-${width}.png` });
        if (tour[index]!.id === "hocus-conceito") {
          await expect(page.locator(".seal")).toContainText("Orçamento");
          await expect(page.locator(".seal")).not.toContainText("Revisar");
        }
        if (tour[index]!.id === "quadro" && lens === "negocio" && (width === 360 || width === 1440))
          await page.screenshot({ path: `docs/preview/quadro-1-4-${width}.png` });
      }
      await expect(page.locator("#tour-title")).toBeFocused();
      if (index < tour.length - 1)
        await page.getByRole("button", { name: "Próximo", exact: true }).click();
    }
  }
  expect(writes).toEqual([]);
  expect(problems).toEqual([]);
});

test("preserva rascunho ao atravessar o simulador pelo guia", async ({ page, request }) => {
  const serial = crypto.randomUUID().replace(/\D/g, "").padEnd(8, "0").slice(-8);
  const result = await request.post("/api/simulator/messages", {
    data: {
      name: "Teste " + serial,
      phone: "219" + serial,
      text: "Olá, preciso de um móvel.",
      requestId: crypto.randomUUID(),
    },
  });
  const { contactId } = await result.json();
  await page.goto("/#atendimento/" + contactId);
  await page.getByRole("button", { name: "Explorar sem guia" }).click();
  await page.getByLabel("Resposta ao cliente").fill("Meu texto em andamento");
  await page.getByRole("button", { name: "Guia" }).click();
  await page.getByRole("button", { name: "Visão de negócio" }).click();
  for (let index = 0; index < 8; index++) {
    await expect(page.getByRole("dialog")).toContainText(`Passo ${index + 1} de`);
    await page.getByRole("button", { name: "Próximo", exact: true }).click();
  }
  await expect(page.getByRole("dialog")).toContainText("Passo 9 de");
  await page.keyboard.press("Escape");
  await page.evaluate((id) => {
    location.hash = "#atendimento/" + id;
  }, contactId);
  await expect(page.getByLabel("Resposta ao cliente")).toHaveValue("Meu texto em andamento");
});

test("o passo de retomada não cobre o cartão em telas pequenas", async ({ page }) => {
  const number = tour.findIndex((step) => step.id === "esfriando") + 1;
  const problems = [];
  for (const width of [320, 360, 720]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/?guia=negocio&passo=" + number);
    const spot = page.locator('.tour-spot[data-step="esfriando"]');
    await expect(spot).toHaveCount(1);
    const a = await spot.boundingBox(),
      b = await page.getByRole("dialog").boundingBox();
    if (!a || a.width < 1 || a.height < 1) problems.push({ width, spot: a, dialog: b });
    if (
      a &&
      b &&
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    )
      problems.push({ width, spot: a, dialog: b });
  }
  expect(problems).toEqual([]);
});

test("elementos de demonstração ficam visíveis", async ({ page }) => {
  test.setTimeout(60_000);
  for (const width of [360, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const id of ["hocus-motivos", "perguntas", "proximo-passo", "esfriando", "valor-funil"]) {
      const number = tour.findIndex((step) => step.id === id) + 1;
      await page.goto("/?guia=negocio&passo=" + number);
      const spot = page.locator(`.tour-spot[data-step="${id}"]`);
      await expect(spot, id + " em " + width).toBeVisible({ timeout: 5000 });
    }
  }
});

test("o guia abre os seis cenários no celular e restaura a lista ao mudar de passo ou sair", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const index = tour.findIndex((step) => step.id === "sim-cenarios") + 1;
  await page.goto("/?guia=negocio&passo=" + index);
  const toggle = page.locator('[data-tour="sim-cenarios"] .scenario-toggle');
  const list = page.locator("#scenarios");
  await expect(page.locator('.tour-spot[data-step="sim-cenarios"]')).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(list).toBeVisible();
  await expect(list.locator(".rooms button")).toHaveCount(6);
  await page.getByRole("button", { name: "Próximo", exact: true }).click();
  await expect(page.locator('.tour-spot[data-step="sim-identificacao"]')).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(list).toBeHidden();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator('.tour-spot[data-step="sim-cenarios"]')).toBeVisible();
  await expect(list).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(list).toBeHidden();
});

test("guia mostra os controles do simulador sem substituir a sessão existente", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto("/");
  const original = JSON.stringify({ name: "Cliente de teste", phone: "+5519999990000" });
  await page.evaluate((value) => sessionStorage.setItem("moversa-client", value), original);
  const index = tour.findIndex((step) => step.id === "sim-envio") + 1;
  for (const width of [320, 360, 720, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/?guia=negocio&passo=" + index);
    await expect(page.locator('textarea[data-tour="sim-envio"]')).toBeVisible();
    await expect(page.locator('.tour-spot[data-step="sim-envio"]')).toBeVisible();
    await page.getByRole("button", { name: "Próximo", exact: true }).click();
    await expect(page.locator('details[data-tour="sim-continuar"]')).toHaveAttribute("open", "");
    await expect(page.locator('.tour-spot[data-step="sim-continuar"]')).toBeVisible();
    await page.keyboard.press("Escape");
    expect(await page.evaluate(() => sessionStorage.getItem("moversa-client"))).toBe(original);
  }
});

test("voltar sai da conversa, mostra a fila e retorna ao simulador no celular", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const writes: string[] = [];
  page.on("request", (request) => {
    if (
      ["POST", "PATCH", "PUT", "DELETE"].includes(request.method()) &&
      request.url().includes("/api/")
    )
      writes.push(request.url());
  });
  await page.setViewportSize({ width: 360, height: 800 });
  const index = tour.findIndex((step) => step.id === "conversa") + 1;
  await page.goto("/?guia=tecnologia&passo=" + index);
  await expect(page.locator('.tour-spot[data-step="conversa"]')).toBeVisible();
  for (const previous of ["busca", "filtros", "fila-resumo", "sim-continuar"]) {
    await page.getByRole("button", { name: "Voltar", exact: true }).click();
    await expect(page.locator(`.tour-spot[data-step="${previous}"]`)).toBeVisible();
  }
  await expect(page.getByRole("button", { name: "Tecnologia", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(writes).toEqual([]);
});
