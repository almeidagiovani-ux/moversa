import { describe, it, expect } from "vitest";
import { scenarios } from "../../web/scenarios";
import { attendReason, queue } from "../../web/format";
import { identity, incoming, type Contact } from "../../shared/chat";

describe("Cenários de atendimento", () => {
  it("usa clientes distintos, entradas válidas e duas falas editáveis por ambiente", () => {
    const numbers = new Set();
    for (const scenario of scenarios) {
      for (const text of [scenario.opening, scenario.followUp]) {
        const parsed = incoming.parse({
          name: scenario.name,
          phone: scenario.phone,
          text,
          requestId: crypto.randomUUID(),
        });
        expect(parsed.phone).toMatch(/^\+55199000000/);
        numbers.add(parsed.phone);
      }
    }
    expect(numbers.size).toBe(6);
    expect(identity.safeParse({ name: "A", phone: "19000" }).success).toBe(false);
  });
  it("espera independe de leitura e tem ordem própria", () => {
    const row: Contact = {
      id: "a",
      name: "Lívia",
      phone: "+5519900000020",
      status: "new",
      lastText: "Olá",
      unread: 1,
      updatedAt: "2026-12-15T14:00:00Z",
      waitingSince: "2026-12-15T14:00:00Z",
    };
    const all = [
      row,
      { ...row, id: "b", name: "Ana", waitingSince: "2026-12-15T12:00:00Z", unread: 0 },
      { ...row, id: "c", status: "closed" as const, waitingSince: null, unread: 0 },
    ];
    expect(queue(all, "", "Aguardando").map((c) => c.id)).toEqual(["b", "a"]);
    expect(queue(all, "livia", "Não lidas")).toEqual([row]);
    expect(queue(all, "(19) 90000", "Fechadas").map((c) => c.id)).toEqual(["c"]);
    expect(queue(all, "", "Todas")).toEqual(all);
  });
  it("Atenda primeiro põe orçamento e medição à frente, com o motivo em palavras", () => {
    const base: Contact = {
      id: "a",
      name: "Sem pedido",
      phone: "+5519900000030",
      status: "new",
      lastText: "Olá",
      unread: 0,
      updatedAt: "2026-12-15T09:00:00Z",
      waitingSince: "2026-12-15T09:00:00Z",
    };
    const now = Date.parse("2026-12-15T12:00:00Z");
    const all: Contact[] = [
      base,
      {
        ...base,
        id: "b",
        intent: "medicao",
        qualification: 33,
        waitingSince: "2026-12-15T11:00:00Z",
      },
      {
        ...base,
        id: "c",
        intent: "orcamento",
        qualification: 56,
        investment: "R$ 25 mil",
        waitingSince: "2026-12-15T10:00:00Z",
      },
      { ...base, id: "d", intent: "pos_venda", waitingSince: "2026-12-15T08:00:00Z" },
    ];
    const order = queue(all, "", "Aguardando");
    expect(order.map((c) => c.id)).toEqual(["c", "b", "d", "a"]);
    expect(attendReason(order[0]!, now)).toBe(
      "Orçamento de R$ 25 mil, 56% qualificado, esperando há 2 h",
    );
    expect(attendReason(order[2]!, now)).toBe("Esperando há 4 h");
  });
});
