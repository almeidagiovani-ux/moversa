import { Fragment, useEffect, useRef, useState, type RefObject } from "react";
import { Check, LoaderCircle, Send } from "lucide-react";
import type { Message, Receipt } from "../shared/chat.ts";
import { clock, dateLabel } from "./format";

export function Avatar({ name }: { name: string }) {
  const words = name.split(/\s+/);
  const text = (words[0]![0]! + (words.length > 1 ? words.at(-1)![0] : "")).toUpperCase();
  const hue = Array.from(name).reduce((sum, char) => sum + char.codePointAt(0)!, 0);
  return (
    <span
      aria-hidden
      className={"avatar " + ["blue", "gold", "lilac", "mint", "terracota"][hue % 5]}
    >
      {text}
    </span>
  );
}
export function Messages({
  items,
  simulator = false,
  focus,
}: {
  items: Message[];
  simulator?: boolean;
  focus?: number;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const last = items.at(-1)?.id;
  useEffect(() => {
    const box = viewport.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [last]);
  useEffect(() => {
    if (focus) {
      const message = document.getElementById("message-" + focus);
      message?.focus({ preventScroll: true });
      message?.scrollIntoView({ block: "center" });
    }
  }, [focus]);
  return (
    <div
      className="messages"
      role="log"
      aria-label="Histórico da conversa"
      tabIndex={0}
      ref={viewport}
    >
      {items.map((item, i) => {
        const mine = item.side === (simulator ? "client" : "agent");
        const day = dateLabel(item.createdAt);
        return (
          <Fragment key={item.id}>
            {(i === 0 || dateLabel(items[i - 1]!.createdAt) !== day) && (
              <div className="date">{day}</div>
            )}
            <div
              id={"message-" + item.id}
              tabIndex={-1}
              className={"bubble" + (mine ? " mine" : "") + (item.id === focus ? " highlight" : "")}
            >
              <span className="sr-only">{mine ? "Você" : "Outra pessoa"}. </span>
              {item.text}
              <time dateTime={item.createdAt}>
                {clock(item.createdAt)}
                {mine && <Check aria-label="Salva" size={15} />}
              </time>
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}

type ComposerProps = {
  draft: string;
  setDraft: (value: string) => void;
  input: RefObject<HTMLTextAreaElement | null>;
  submit: (text: string, key: string) => Promise<Receipt>;
  simulator?: boolean;
};
export function Composer({
  draft,
  setDraft,
  input,
  submit,
  simulator,
  onWrite,
}: ComposerProps & { onWrite?: () => void }) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const attempt = useRef<{ text: string; key: string } | null>(null);
  async function send() {
    const text = draft.trim();
    if (!text || sending) return;
    attempt.current ??= { text, key: crypto.randomUUID() };
    setSending(true);
    setError("");
    try {
      await submit(text, attempt.current.key);
      setDraft("");
      attempt.current = null;
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
      input.current?.focus();
    }
  }
  const edited = !!error && !!attempt.current && attempt.current.text !== draft.trim();
  const label = simulator ? "Mensagem do cliente" : "Resposta ao cliente";
  return (
    <form
      className="compose"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      {error && (
        <p role="alert">
          {error}{" "}
          {edited
            ? "A tentativa original pode estar salva. Restaure o texto para conferir sem duplicar."
            : "O texto foi mantido."}
          {edited && (
            <button
              type="button"
              className="ml-1 underline"
              onClick={() => {
                setDraft(attempt.current!.text);
                input.current?.focus();
              }}
            >
              Restaurar texto original
            </button>
          )}
        </p>
      )}
      <div className="write">
        <textarea
          data-tour={simulator ? "sim-envio" : "resposta"}
          aria-label={label}
          ref={input}
          onFocus={onWrite}
          rows={1}
          maxLength={2000}
          value={draft}
          placeholder={simulator ? "Escreva uma mensagem…" : "Escreva uma resposta…"}
          readOnly={sending}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <button
          className="send"
          disabled={!draft.trim() || sending}
          aria-label={
            edited
              ? "Tentar com o texto editado"
              : error
                ? "Tentar enviar novamente"
                : "Enviar mensagem"
          }
        >
          {sending ? <LoaderCircle className="animate-spin" size={20} /> : <Send size={19} />}
        </button>
      </div>
      <div className="help">
        <span>Enter para enviar · Shift + Enter para nova linha</span>
        <span aria-live="polite">
          {draft.length >= 1800 ? draft.length + " / 2000" : sending ? "Enviando…" : ""}
        </span>
      </div>
    </form>
  );
}
