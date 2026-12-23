import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import { scenarios } from "../../web/scenarios";
import { standard } from "../../shared/qualificacao";
import { readdirSync, readFileSync } from "node:fs";

function customer() {
  const serial = crypto.randomUUID().replace(/\D/g, "").padEnd(8, "0").slice(-8);
  return { name: "Teste " + serial, phone: "359" + serial };
}
const sample = (room: string) => scenarios.find((s) => s.room === room)!;
async function send(request: APIRequestContext, person: ReturnType<typeof customer>, text: string) {
  const response = await request.post("/api/simulator/messages", {
    data: { ...person, text, requestId: crypto.randomUUID() },
  });
  expect(response.status()).toBe(201);
  return (await response.json()) as { contactId: string; id: number };
}
async function openPanel(page: Page) {
  if (page.viewportSize()!.width < 1081) await page.locator(".toggle").click();
}
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        document.documentElement.scrollHeight <= innerHeight + 1,
    ),
  ).toBe(true);
}
for (const width of [360, 1440]) {
  test(
    "qualificação, perguntas, linha ao vivo e aprovação pelo teclado · " + width,
    async ({ page, context, request }) => {
      await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
      const customerOne = customer();
      const scenario = sample("Lavanderia");
      const first = await send(request, customerOne, scenario.opening);
      const path = "/#atendimento/" + first.contactId;
      await page.goto(path);
      const draft = page.getByLabel("Resposta ao cliente");
      await draft.fill("Boa tarde! Pode me ajudar?");
      await openPanel(page);
      // Hocus começa recolhido, com o veredito no título.
      const hocusToggle = page.getByRole("button", { name: /Hocus.*Sistema 1/ });
      await expect(hocusToggle).toHaveAttribute("aria-expanded", "false");
      await expect(hocusToggle).toContainText("Orçamento");
      await hocusToggle.click();
      for (const name of ["Atendimento", "Negócios", "Simulador"])
        await expect(page.getByRole("link", { name, exact: true }).locator("svg")).toBeVisible();
      const seal = page.locator(".seal"),
        q = page.locator(".qualification");
      await expect(seal).toHaveCount(1);
      await expect(seal).toHaveText(/Orçamento/);
      await expect(page.locator(".signals>div").first()).toHaveCSS("animation-name", "none");
      await expect(q.locator(".track>span")).toHaveCSS("transition-duration", "0s");
      await expect(page.locator(".reasons")).toHaveCount(0);
      await seal.press("Space");
      await expect(page.locator(".reasons li")).toHaveCount(3);
      for (const threshold of ["0,75", "0,65", "0,50"])
        await expect(page.locator(".reasons")).toContainText("mínimo " + threshold);
      await seal.press("Enter");
      await expect(page.locator(".reasons")).toHaveCount(0);
      await expect(page.locator(".insights")).not.toContainText(
        /probabilidade|chance|Resumo da ficha/i,
      );
      await expect(q).toContainText("22%");
      await expect(q).toContainText("2 de 9");
      await expect(q).toContainText("Inicial");
      await expect(page.locator(".breakdown")).toHaveCount(0);
      const channel = page.getByRole("button", { name: "Linha do tempo" });
      const other = await context.newPage();
      await other.goto(path);
      await openPanel(other);
      await other.getByRole("button", { name: "Linha do tempo" }).press("Enter");
      await expect(other.locator(".timeline .client")).toHaveCount(1);
      await expect(other.locator(".bloqueada .point")).toContainText("Medidas");
      const last = await send(request, customerOne, scenario.followUp);
      await expect(q).toContainText("33%");
      await expect(q).toContainText("+11%");
      await expect(q).toContainText("3 de 9");
      await expect(page.locator(".seal")).toHaveCount(1);
      await expect(other.locator(".timeline .client")).toHaveCount(2);
      await expect(other.locator(".bloqueada")).toHaveCount(0);
      await expect(other.locator(".sugerida")).toHaveCount(1);
      await expect(other.locator(".superada")).toHaveCount(1);
      await expect(other.locator(".timeline")).toContainText("Qualificação 22% → 33%");
      const missing = page.locator(".chips:not(.checked)");
      for (const text of ["Prazo", "Cidade"]) {
        const btn = missing.getByRole("button", { name: text });
        await btn.press("Enter");
        await expect(btn).toHaveAttribute("aria-pressed", "true");
      }
      await expect(draft).toHaveValue(
        ["Boa tarde! Pode me ajudar?", standard.prazo[1], standard.cidade[1]].join("\n"),
      );
      await q.press("Enter");
      await expect(page.locator(".breakdown .between")).toHaveCount(9);
      await expect(page.locator(".breakdown")).toContainText("2 m por 1,5 m");
      await noOverflow(page);
      await channel.press("Enter");
      const timeline = page.locator(".timeline");
      await expect(timeline.locator(".client .point")).toHaveCount(2);
      const event = timeline.locator('[data-event="qualification"] .point').first();
      await expect(event).toContainText("Qualificação 22% → 33%");
      await expect(event).toHaveCSS("color", "rgb(26, 52, 48)");
      await expect(event.locator("strong")).toHaveCSS("color", "rgb(26, 52, 48)");
      await expect(timeline.locator("[aria-expanded=true]")).toHaveCount(0);
      await expect(timeline.locator(".event-body,canvas")).toHaveCount(0);
      await expect(timeline).not.toContainText(scenario.followUp);
      await expect(timeline.locator(".point svg").first()).toBeVisible();
      const entry = timeline.locator(".sugerida").first();
      await entry.locator(".point").press("Enter");
      await expect(entry).toContainText("Condição de parada");
      await entry.getByRole("button", { name: "Aprovar" }).press("Enter");
      await expect(timeline.locator(".aprovada")).toContainText(
        "Proposta registrada. Nada foi executado.",
      );
      await expect(other.locator(".decision")).toContainText("Automação aprovada");
      await expect(timeline.locator(".aprovada .point")).toBeFocused();
      await noOverflow(page);
      await page.reload();
      await openPanel(page);
      await channel.click();
      await expect(timeline.locator(".decision")).toHaveCount(1);
      await expect(timeline.locator(".draft .event-body")).toHaveCount(0);
      await timeline.locator(".draft .point").first().press("Enter");
      await expect(timeline.getByRole("button", { name: "Usar rascunho" })).toBeVisible();
      await timeline.locator(".client .point").first().press("Space");
      await timeline
        .locator(".client")
        .first()
        .getByRole("button", { name: "Ver no chat" })
        .press("Enter");
      await expect(page.locator("#message-" + last.id)).toBeFocused();
      await noOverflow(page);
    },
  );
}
test("Medição tem oito itens, Andamento e Pós-venda não exibem percentual de qualificação", async ({
  page,
  request,
}) => {
  for (const room of ["Quarto", "Escritório", "Banheiro"]) {
    const client = customer(),
      s = sample(room);
    const { contactId } = await send(request, client, s.opening);
    await page.goto("/#atendimento/" + contactId);
    if (room === "Quarto") {
      await expect(page.locator(".qualification")).toContainText("de 8");
      await expect(page.locator(".visit")).toContainText("será coletado na visita");
      await expect(page.locator(".chips").getByRole("button", { name: "Medidas" })).toHaveCount(0);
      await send(request, client, s.followUp);
      await expect(page.locator(".seal")).toContainText("Medição");
      await expect(page.locator(".seal")).not.toContainText("Revisar");
    } else {
      await expect(page.locator(".not-applicable")).toHaveText("Qualificação não se aplica");
      await expect(page.locator(".qualification")).toHaveCount(0);
    }
    if (room === "Banheiro") {
      await send(request, client, s.followUp);
      await expect(page.locator(".seal")).toContainText("Pós-venda");
      await expect(page.locator(".seal")).not.toContainText("Revisar");
      await expect(page.getByRole("button", { name: "Criar negócio" })).toHaveCount(0);
    }
  }
});
test("confirmar o arquivo requer uma ação humana e libera a sugestão na linha do tempo", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const s = sample("Cozinha"),
    user = customer();
  const { contactId } = await send(request, user, s.opening);
  await page.goto("/#atendimento/" + contactId);
  await openPanel(page);
  const channel = page.getByRole("button", { name: "Linha do tempo" });
  await channel.press("Enter");
  await expect(page.locator(".bloqueada").first()).toContainText("Planta ou fotos");
  await send(request, user, s.followUp);
  await expect(page.locator(".superada")).toHaveCount(1);
  await expect(page.locator(".sugerida")).toHaveCount(1);
  await page.getByRole("button", { name: "Ficha", exact: true }).press("Enter");
  await page.locator(".explain").press("Enter");
  await page.getByRole("button", { name: "Confirmar ou editar Planta ou fotos" }).press("Enter");
  const confirm = page.locator(".confirm-item");
  await confirm.getByRole("textbox").fill("Planta conferida na demonstração");
  await confirm.getByRole("combobox").selectOption({ index: 1 });
  await confirm.getByRole("button", { name: "Confirmar" }).click();
  await expect(confirm.getByRole("checkbox")).not.toBeChecked();
  await confirm.getByText(/Conferi o arquivo/).click();
  await expect(confirm.getByRole("checkbox")).toBeChecked();
  await noOverflow(page);
  await confirm.getByRole("button", { name: "Confirmar" }).press("Enter");
  await expect(confirm).toHaveCount(0);
  await channel.press("Enter");
  await expect(page.locator(".sugerida")).toHaveCount(1);
  await expect(page.locator(".superada")).toHaveCount(1);
  await expect(page.locator(".bloqueada")).toHaveCount(0);
  await page.locator(".sugerida .point").first().press("Enter");
  await page.getByRole("button", { name: "Descartar" }).press("Enter");
  await expect(page.locator(".descartada")).toHaveCount(1);
  await noOverflow(page);
});
test("Hocus aguarda o retorno para mostrar os três critérios, sem animação de espera nas barras", async ({
  page,
  request,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const { id, contactId } = await send(request, customer(), "Quero um projeto.");
  await page.route("**/api/assistant", (r) =>
    r.fulfill({ json: { jev: true, openRouter: false } }),
  );
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/analysis", async (r) => {
    await ready;
    await r.fulfill({
      json: {
        through: id,
        evidenceId: id,
        category: null,
        jev: "review",
        scores: { pedido: 0.86, intencao: 0.88, evidencia: 0.49 },
        brief: null,
        openRouter: "missing",
      },
    });
  });
  await page.goto("/#atendimento/" + contactId);
  await page.getByRole("button", { name: "Analisar conversa" }).click();
  try {
    await expect(page.getByText("Classificando…")).toBeVisible();
    await expect(page.locator("meter,.verdict")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.locator("meter")).toHaveCount(3);
  const durations = await page.locator(".signals>div").evaluateAll((rows) =>
    rows.map((el) => {
      const css = getComputedStyle(el);
      return parseFloat(css.animationDuration) + parseFloat(css.animationDelay);
    }),
  );
  expect(durations[0]).toBeLessThan(durations[1]!);
  expect(durations[1]).toBeLessThan(durations[2]!);
  expect(durations[2]).toBeLessThanOrEqual(1.5);
  await expect(page.locator(".verdict [aria-live]")).toContainText("Revisar", { timeout: 1500 });
  await expect(page.locator(".signals .failed")).toHaveCount(1);
  await expect(page.locator(".verdict")).not.toContainText(/Medição|Orçamento|probabilidade/i);
  for (const file of readdirSync("web", { recursive: true, encoding: "utf8" }).filter((n) =>
    /\.(tsx?|html)$/.test(n),
  ))
    expect(readFileSync("web/" + file, "utf8")).not.toContain("<canvas");
});
