import { items } from "../../shared/qualificacao.ts";
import { afterEach, expect, it, vi } from "vitest";
import { scheduler } from "../../server/ai/scheduler.ts";
import { accumulate, validateChanges } from "../../server/ai/update.ts";
import { redact } from "../../server/ai/analyze.ts";
import { replay } from "../../server/ai/replay.ts";
import { scenarios } from "../../web/scenarios.ts";
import type { Snapshot } from "../../shared/chat.ts";
import { readdirSync, readFileSync } from "node:fs";
const snapshot: Snapshot = {
  through: 999,
  category: "orcamento",
  evidenceId: 101,
  brief: null,
  jev: "ok",
  openRouter: "ok",
};
afterEach(() => vi.useRealTimers());
it("preserva medidas e mascara telefones brasileiros identificáveis", () => {
  expect(redact("A parede tem 2400 1800")).toBe("A parede tem 2400 1800");
  for (const phone of ["(19) 98888-7766", "19 3333-4444", "+55 19 98888-7766", "98888-7766"])
    expect(redact("Contato " + phone)).toBe("Contato [oculto]");
});
it("cita a intenção anterior aos dados ocultos sem expor o contato", () => {
  const source = "Quero orçamento de um armário de cozinha. Meu WhatsApp é (19) 98888-7766";
  const masked = redact(source);
  const rows = validateChanges([{ id: 101, text: masked }], 1, [], snapshot);
  expect(rows[0]?.value).toBe("Quero orçamento de um armário de cozinha. Meu WhatsApp é");
  expect(source).toContain(rows[0]?.value);
  expect(rows[0]?.value).not.toContain("[oculto]");
  expect(validateChanges([{ id: 101, text: "Pedido [oculto]" }], 1, [], snapshot)).toEqual([]);
});
it("três falas em cinco segundos consolidam uma análise, nova fala em voo aguarda sem sobreposição", async () => {
  vi.useFakeTimers();
  let end!: () => void;
  const first = new Promise<void>((resolve) => {
    end = resolve;
  });
  let running = 0;
  const work = vi.fn(async () => {
    running++;
    expect(running).toBe(1);
    await first;
    running--;
    return snapshot;
  });
  const q = scheduler(work);
  for (let i = 0; i < 3; i++) {
    q.schedule("a");
    await vi.advanceTimersByTimeAsync(900);
  }
  await vi.advanceTimersByTimeAsync(4099);
  expect(work).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(work).toHaveBeenCalledTimes(1);
  q.schedule("a");
  q.schedule("a");
  expect(() => q.run("a")).toThrow("andamento");
  await vi.advanceTimersByTimeAsync(7000);
  expect(work).toHaveBeenCalledTimes(1);
  end();
  await vi.advanceTimersByTimeAsync(1);
  expect(work).toHaveBeenCalledTimes(2);
  await q.close();
});
it("antecipa a fila pelo botão, sinaliza execução e evita a segunda consulta automática", async () => {
  vi.useFakeTimers();
  const work = vi.fn(async () => snapshot);
  const changed = vi.fn();
  const q = scheduler(work, 5000, changed);
  q.schedule("a");
  expect(q.status("a")).toMatchObject({ analyzing: true, analysisRunning: false });
  const manual = q.run("a");
  expect(q.status("a")).toMatchObject({ analyzing: true, analysisRunning: true });
  expect(changed).toHaveBeenCalledTimes(1);
  expect(() => q.run("a")).toThrow("andamento");
  await manual;
  expect(changed).toHaveBeenCalledTimes(2);
  expect(q.status("a")).toMatchObject({ analyzing: false, analysisRunning: false });
  await vi.advanceTimersByTimeAsync(5001);
  expect(work).toHaveBeenCalledTimes(1);
  await q.close();
});
it("lê desde a primeira fala em lotes e envia estado, falas novas e contexto sem dados de contato", async () => {
  const lines = Array.from({ length: 11 }, (_, i) => ({
    id: 100 + i,
    text:
      i === 0
        ? "Meu pedido no teste@example.org. R$ 8 mil"
        : i === 10
          ? "na verdade, meu teto é R$ 6 mil"
          : "Mais informações " + i,
  }));
  const requests: { falas: string[]; ficha: Record<string, string>; primeiraFalaNova: number }[] =
    [];
  const result = await accumulate(
    lines,
    0,
    [],
    {
      OPENROUTER_API_KEY: "teste",
      OPENROUTER_MODEL: "modelo",
      TYPESAFE_API_KEY: "",
      TYPESAFE_MODEL: "",
    },
    async (_, init) => {
      const raw = String(init?.body);
      expect(raw).not.toContain("teste@example.org");
      const input = JSON.parse(JSON.parse(raw).messages[1].content);
      requests.push(input);
      const first = requests.length === 1;
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                resumo: "Ficha",
                proximoPasso: "Conferir",
                resposta: "Podemos revisar?",
                fluxo: null,
                qualificacao: Object.fromEntries(
                  items.map((key) => [key, { status: "faltando", valor: null, messageId: null }]),
                ),
                dependencias: [],
                mudancas: [
                  {
                    campo: "investimento",
                    valor: first ? "R$ 8 mil" : "R$ 6 mil",
                    message_id: first ? 1 : input.falas.length,
                  },
                ],
              }),
            },
          },
        ],
      });
    },
  );
  expect(requests).toHaveLength(2);
  expect(requests[0]!.falas[0]).toContain("[oculto]");
  expect(requests[1]).toMatchObject({ ficha: { investimento: "R$ 8 mil" }, primeiraFalaNova: 3 });
  expect(result.changes).toEqual([{ field: "investimento", value: "R$ 6 mil", messageId: 110 }]);
});
it("só aceita texto literal da fala nova com posição existente", () => {
  const rows = validateChanges(
    [
      { id: 12, text: "já passou" },
      { id: 47, text: "até segunda [oculto]" },
    ],
    2,
    [
      { campo: "prazo", valor: "segunda", message_id: 2 },
      { campo: "investimento", valor: "já passou", message_id: 1 },
      { campo: "resumo", valor: "invenção", message_id: 2 },
      { campo: "proximo_passo", valor: "segunda", message_id: 3 },
      { campo: "intencao", valor: "[oculto]", message_id: 2 },
    ],
    snapshot,
  );
  expect(rows).toEqual([{ field: "prazo", value: "segunda", messageId: 47 }]);
});
it("seis cenários têm duas gravações, com citações por id local e sem aplicar a texto alterado", () => {
  for (const s of scenarios) {
    const lines = [
      { id: 71, text: s.opening },
      { id: 93, text: s.followUp },
    ];
    for (const group of [lines.slice(0, 1), lines]) {
      const r = replay(group)!;
      expect(r.report.through).toBe(group.at(-1)!.id);
      for (const f of r.changes)
        expect(group.find((m) => m.id === f.messageId)?.text).toContain(f.value);
    }
    expect(replay([{ id: 2, text: s.opening + " modificado" }])).toBeUndefined();
  }
});
it("a terminologia descreve uma ficha acumulada no código e no README", () => {
  for (const file of [
    "README.md",
    ...["server", "shared", "web"].flatMap((root) =>
      readdirSync(root, { recursive: true, encoding: "utf8" })
        .filter((name) => /\.(tsx?|md)$/.test(name))
        .map((name) => root + "/" + name),
    ),
  ])
    expect(readFileSync(file, "utf8")).not.toContain(["R", "A", "G"].join(""));
});
