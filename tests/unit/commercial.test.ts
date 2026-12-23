import { expect, it } from "vitest";
import {
  coldDays,
  followUp,
  laneTotal,
  parseInvestment,
  shortMoney,
} from "../../shared/commercial.ts";

it("lê valores monetários sem estimar faixas ou textos ambíguos", () => {
  expect(parseInvestment("R$ 8 mil")).toBe(8000);
  expect(parseInvestment("R$ 25.000")).toBe(25000);
  expect(parseInvestment("até R$ 6 mil")).toBe(6000);
  expect(parseInvestment("R$ 12,5 mil")).toBe(12500);
  expect(parseInvestment("de R$ 5 mil a R$ 9 mil")).toBeNull();
  expect(parseInvestment(undefined)).toBeNull();
});
it("marca apenas a última fala de cliente com mais de três dias", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");
  expect(coldDays("2026-12-13T12:00:00Z", now)).toBeNull();
  expect(coldDays("2026-12-11T12:00:00Z", now)).toBe(5);
  expect(coldDays("invalid", now)).toBeNull();
});
it("retomada menciona o pedido sem criar preço ou pressionar", () => {
  expect(followUp("armário da cozinha", null)).toContain("armário da cozinha");
  expect(followUp("armário da cozinha", null)).not.toMatch(/desconto|R\$|responda/i);
});
it("resume o valor da etapa sem estimar negócios sem investimento", () => {
  expect(shortMoney(41000)).toBe("R$ 41 mil");
  expect(shortMoney(12500)).toBe("R$ 12,5 mil");
  expect(shortMoney(800)).toBe("R$ 800");
  expect(laneTotal([25000, 6000, null])).toBe("R$ 31 mil · +1 a confirmar");
  expect(laneTotal([null, null])).toBe("2 a confirmar");
  expect(laneTotal([])).toBe("Sem valores");
});
