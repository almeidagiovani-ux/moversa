// Apenas o trecho inserido pelo botão ainda intacto pode ser retirado por ele.
type Insertion = { question: string; newline: boolean };
export type ReplyDraft = { text: string; inserted: Insertion[] };
export const blankReply: ReplyDraft = { text: "", inserted: [] };

export function editReply(draft: ReplyDraft, text: string): ReplyDraft {
  const inserted = draft.inserted.filter(({ question }) => {
    const start = text.indexOf(question);
    if (start < 0 || start !== text.lastIndexOf(question)) return false;
    const next = text[start + question.length];
    return (!start || text[start - 1] === "\n") && (!next || next === "\n");
  });
  return { text, inserted };
}

export function toggleQuestion(draft: ReplyDraft, question: string): ReplyDraft {
  const { text, inserted } = draft;
  const entry = inserted.find((row) => row.question === question);
  if (!entry) {
    if (text.includes(question)) return draft;
    const newline = !!text && !text.endsWith("\n");
    const next = text + (newline ? "\n" : "") + question;
    if (next.length > 2000) return draft;
    return { text: next, inserted: [...inserted, { question, newline }] };
  }
  const start = text.indexOf(question);
  const before = text.slice(0, start);
  const after = text.slice(start + question.length);
  const rest = inserted.filter((row) => row !== entry);
  if (entry.newline && before.endsWith("\n"))
    return { text: before.slice(0, -1) + after, inserted: rest };
  // A próxima pergunta herda a quebra de linha que já pertencia ao atendente.
  const following = rest.find((row) => after.startsWith("\n" + row.question));
  if (following)
    return {
      text: before + after.slice(1),
      inserted: rest.map((row) => (row === following ? { ...row, newline: false } : row)),
    };
  return { text: before + after, inserted: rest };
}
