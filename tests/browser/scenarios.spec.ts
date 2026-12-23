import { test, expect } from "@playwright/test";
import { scenarios } from "../../web/scenarios";
for (const width of [360, 768, 1440]) {
  test("Cenários editáveis, sem disparar mensagens ao escolher · " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    let sends = 0;
    page.on("request", (r) => {
      if (r.url().endsWith("/simulator/messages")) sends++;
    });
    await page.goto("/simulador");
    for (const item of scenarios) {
      if (width <= 850) await page.locator(".scenario-toggle").click();
      await page
        .getByRole("button", { name: new RegExp(item.room) })
        .last()
        .click();
      await expect(page.getByLabel("Nome do cliente")).toHaveValue(item.name);
      // Um telefone que já tem conversa troca para outro número fictício com o mesmo final.
      await expect(page.getByLabel("Telefone com DDD")).toHaveValue(
        new RegExp("^\\(19\\) 9000\\d-" + item.phone.slice(-4) + "$"),
      );
      if (item.room === "Lavanderia") {
        await expect(
          page.getByRole("status").filter({ hasText: "já tem uma conversa" }),
        ).toBeVisible();
        await expect(page.getByLabel("Telefone com DDD")).not.toHaveValue(item.phone);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    await page.getByRole("button", { name: "Abrir conversa" }).click();
    await page.getByRole("button", { name: "Usar um pedido de exemplo" }).click();
    const input = page.getByLabel("Mensagem do cliente");
    await expect(input).toHaveValue(scenarios[5]!.opening);
    expect(sends).toBe(0);
    await input.press("Enter");
    await page.getByText(/Continuar cenário/).click();
    await page.getByRole("button", { name: "Preparar segunda mensagem" }).click();
    await expect(input).toHaveValue(scenarios[5]!.followUp);
    expect(sends).toBe(1);
    await input.press("Enter");
    await expect(input).toHaveValue("");
    expect(sends).toBe(2);
  });
}
