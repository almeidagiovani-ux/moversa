import { expect, it } from "vitest";
import { existsSync } from "node:fs";
import { stepSchema, tour } from "../../shared/tour.ts";

it("valida catálogo e arquivos das duas lentes", () => {
  expect(tour.length).toBeGreaterThanOrEqual(48);
  expect(new Set(tour.map((step) => step.id)).size).toBe(tour.length);
  for (const step of tour) {
    expect(stepSchema.safeParse(step).success).toBe(true);
    expect(step.negocio.texto.trim()).not.toBe("");
    expect(step.tecnologia.texto.trim()).not.toBe("");
    expect(step.negocio.texto.split(/\s+/).length).toBeLessThanOrEqual(70);
    expect(step.tecnologia.texto.split(/\s+/).length).toBeLessThanOrEqual(70);
    expect(step.tecnologia.arquivos.every((file) => existsSync(file))).toBe(true);
    expect(JSON.stringify(step)).not.toMatch(/\bRAG\b|probabilidade/i);
    for (const prohibited of [
      ["Gio", "vani"],
      ["Co", "dex"],
      ["Cla", "ude"],
    ])
      expect(JSON.stringify(step).toLowerCase()).not.toContain(prohibited.join("").toLowerCase());
  }
});
