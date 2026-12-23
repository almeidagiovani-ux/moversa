import { it, expect } from "vitest";
import { blankReply, editReply, toggleQuestion } from "../../web/draft.ts";
import { standard } from "../../shared/qualificacao.ts";
const a = standard.medidas[1],
  b = standard.decisor[1],
  c = standard.cidade[1];

it.each(["", "Olá, bom dia!", "Primeira linha\nSegunda linha\n"])(
  "retira perguntas em ordem livre preservando o texto inicial %j",
  (text) => {
    let draft = editReply(blankReply, text);
    for (const q of [a, b, c, a, c]) draft = toggleQuestion(draft, q);
    expect(draft.text).toBe(text + (text && !text.endsWith("\n") ? "\n" : "") + b);
    expect(toggleQuestion(draft, b)).toEqual({ text, inserted: [] });
  },
);

it("protege texto digitado, pergunta editada e o limite de 2.000 caracteres", () => {
  const manual = editReply(blankReply, a);
  expect(toggleQuestion(manual, a)).toEqual(manual);
  const edit = editReply(toggleQuestion(manual, b), a + "\nVamos combinar uma visita?");
  expect(edit.inserted).toHaveLength(0);
  expect(toggleQuestion(toggleQuestion(edit, b), b)).toEqual(edit);
  const max = editReply(blankReply, "x".repeat(1999 - a.length));
  expect(toggleQuestion(max, a).text.length).toBe(2000);
  const full = editReply(max, max.text + "x");
  expect(toggleQuestion(full, a)).toBe(full);
});

it("mantém o texto escrito depois e solta a seleção se o atendente alterar o trecho", () => {
  const start = toggleQuestion(editReply(blankReply, "Bom dia!"), c);
  const extra = editReply(start, start.text + "\nMuito obrigado!");
  expect(toggleQuestion(extra, c).text).toBe("Bom dia!\nMuito obrigado!");
  const change = editReply(start, start.text + " (Pode ser só a região.)");
  expect(change.inserted).toHaveLength(0);
  expect(toggleQuestion(change, c).text).toBe(change.text);
});
