import { useEffect, useRef, useState } from "react";
import {
  MessageCircle,
  ScanText,
  ClipboardCheck,
  ArrowUpRight,
  PenLine,
  Workflow,
  UserCheck,
  ChevronDown,
  LockKeyhole,
  FileCheck2,
  Check,
  X,
} from "lucide-react";
import type { Entry } from "../shared/timeline";
import { intents } from "../shared/assistant";
import { standard } from "../shared/qualificacao";
import type { Message } from "../shared/chat";
import { api, path, useData, type Live } from "./api";
import { clock, dateLabel } from "./format";
import { hasContent } from "./AssistantControls";
import { Reasons } from "./Insights";
const icons = {
  client: MessageCircle,
  hocus: ScanText,
  qualification: ClipboardCheck,
  plan: ArrowUpRight,
  draft: PenLine,
  automation: Workflow,
  decision: FileCheck2,
  human: UserCheck,
};

function title(e: Entry) {
  switch (e.kind) {
    case "client":
      return "Cliente";
    case "hocus":
      return e.payload.category ? intents[e.payload.category] : "Revisar";
    case "qualification":
      return "Qualificação " + e.payload.before + "% → " + e.payload.after + "%";
    case "plan":
      return "Próximo passo sugerido";
    case "draft":
      return "Rascunho gerado";
    case "automation":
      return (
        "Automação " + e.state + (e.state === "bloqueada" ? " · " + e.reasons?.join(", ") : "")
      );
    case "decision":
      return e.payload.approved ? "Automação aprovada" : "Automação descartada";
    case "human":
      return e.payload.title;
  }
}

type Props = {
  id: string;
  live: Live;
  messages: Message[];
  show: (n: number) => void;
  insert: (s: string) => void;
  draft: string;
};
function Point({ event: e, id, messages, show, live, draft, insert }: Props & { event: Entry }) {
  const [expanded, expand] = useState(false);
  const beforeTour = useRef<boolean | null>(null);
  useEffect(() => {
    const prepare = (event: Event) => {
      if (
        e.kind !== "automation" ||
        !["automacao", "superada", "bloqueio"].includes((event as CustomEvent<string>).detail)
      )
        return;
      if (beforeTour.current === null) beforeTour.current = expanded;
      expand(true);
    };
    const restore = () => {
      if (beforeTour.current !== null) expand(beforeTour.current);
      beforeTour.current = null;
    };
    window.addEventListener("moversa-tour-prepare", prepare);
    window.addEventListener("moversa-tour-end", restore);
    return () => {
      window.removeEventListener("moversa-tour-prepare", prepare);
      window.removeEventListener("moversa-tour-end", restore);
    };
  }, [e.kind, expanded]);
  const point = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const Icon = e.state === "bloqueada" ? LockKeyhole : icons[e.kind];
  const source = messages.find((m) => m.id === e.messageId);
  async function decide(approved: boolean) {
    setError("");
    setBusy(true);
    try {
      await api(path(id) + "/automations", { proposal: e.id, approved });
      if (
        !document.activeElement ||
        document.activeElement === document.body ||
        point.current?.parentElement?.contains(document.activeElement)
      )
        point.current?.focus({ preventScroll: true });
      live.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <li
      data-tour={e.kind === "automation" ? "automacao bloqueio" : undefined}
      className={e.state ?? e.kind}
      data-event={e.kind}
    >
      <button
        ref={point}
        className="point"
        aria-expanded={expanded}
        onClick={() => {
          expand(!expanded);
          if (!expanded)
            requestAnimationFrame(() =>
              point.current?.parentElement?.scrollIntoView({ block: "nearest" }),
            );
        }}
      >
        <span>
          <Icon size={16} />
        </span>
        <strong>
          {title(e)}
          {e.kind === "hocus" && (e.payload.category ? <Check size={15} /> : <X size={15} />)}
          {e.kind === "automation" && (
            <small className="flow-name">
              {e.payload.flow.acao.length > 42
                ? e.payload.flow.acao.slice(0, 42).replace(/\s+\S*$/, "") + "…"
                : e.payload.flow.acao}
            </small>
          )}
          {e.recorded && <small>Gravada</small>}
        </strong>
        <time title={dateLabel(e.createdAt)} dateTime={e.createdAt}>
          {clock(e.createdAt)}
        </time>
        <ChevronDown size={14} />
      </button>
      {expanded && (
        <div className="event-body">
          <small>
            {e.kind === "client"
              ? "Cliente"
              : e.actor === "humano"
                ? "Atendente local"
                : "Assistentes"}{" "}
            · {dateLabel(e.createdAt)} · {clock(e.createdAt)}
          </small>
          {e.kind === "client" && e.messageId && (
            <button className="source-link" onClick={() => show(e.messageId!)}>
              Ver no chat
              <ArrowUpRight size={15} />
            </button>
          )}
          {e.kind === "hocus" && <Reasons result={e.payload} messages={messages} show={show} />}
          {e.kind === "qualification" &&
            e.payload.changes.map(({ key, item }) => (
              <div key={key}>
                <strong>
                  {standard[key][0]} ·{" "}
                  {item.status === "ok"
                    ? "Validado"
                    : item.status === "incerto"
                      ? "Incerto"
                      : "Faltando"}
                </strong>
                {item.messageId && (
                  <button className="source-link" onClick={() => show(item.messageId!)}>
                    {item.valor ?? "Ver fala"}
                    <ArrowUpRight size={14} />
                  </button>
                )}
                {item.reason && <p>{item.reason}</p>}
              </div>
            ))}
          {e.kind === "draft" && !hasContent(e.payload.text) && (
            <p>Não há rascunho para esta análise.</p>
          )}
          {e.kind === "draft" && hasContent(e.payload.text) && (
            <>
              <p>{e.payload.text}</p>
              <button
                className="action"
                disabled={!!draft.trim()}
                onClick={() => insert(e.payload.text)}
              >
                <PenLine size={15} />
                Usar rascunho
              </button>
              {draft.trim() && <small>Seu rascunho foi preservado.</small>}
            </>
          )}
          {e.kind === "plan" && (
            <p>
              {hasContent(e.payload.text) ? e.payload.text : "A análise não trouxe uma orientação."}
            </p>
          )}
          {e.kind === "human" && <p>{e.payload.detail}</p>}
          {e.kind === "decision" && <p>Proposta registrada. Nada foi executado.</p>}
          {e.kind === "automation" && (
            <>
              <div className="flow">
                <dl>
                  {[
                    ["Gatilho", e.payload.flow.gatilho],
                    ["Ação interna", e.payload.flow.acao],
                    ["Condição de parada", e.payload.flow.parada],
                  ].map(([name, value]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              {source && (
                <button className="evidence" onClick={() => show(source.id)}>
                  “{source.text}”
                  <strong>
                    Ver no chat <ArrowUpRight size={14} />
                  </strong>
                </button>
              )}
              {e.state === "bloqueada" && <p>Aguardando confirmação · {e.reasons?.join(", ")}.</p>}
              {e.state === "sugerida" && (
                <div className="choices">
                  <button disabled={busy} onClick={() => decide(true)}>
                    <Check size={15} />
                    Aprovar
                  </button>
                  <button disabled={busy} onClick={() => decide(false)}>
                    <X size={14} />
                    Descartar
                  </button>
                </div>
              )}
              <p>Proposta registrada. Nada foi executado.</p>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </li>
  );
}
export function Timeline(props: Props) {
  const { data, error } = useData<Entry[]>(path(props.id) + "/timeline", props.live.revision);
  if (error)
    return (
      <p role="alert">
        {error}{" "}
        <button className="action secondary" onClick={props.live.refresh}>
          Tentar novamente
        </button>
      </p>
    );
  if (!data) return <p role="status">Carregando eventos…</p>;
  return (
    <ol
      data-tour="linha-tempo imutavel"
      className="timeline"
      aria-label="Eventos mais recentes primeiro"
    >
      {data.map((event) => (
        <Point key={event.id} event={event} {...props} />
      ))}
    </ol>
  );
}
