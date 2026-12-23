import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ArrowUpRight,
  ScanText,
  Sparkles,
  Check,
  X,
  ChevronDown,
  Plus,
  PenLine,
  ClipboardList,
  House,
  Ruler,
  PanelsTopLeft,
  Palette,
  Wallet,
  CalendarDays,
  MapPin,
  Images,
  Users,
  Info,
  CircleHelp,
  Minus,
} from "lucide-react";
import { ModuleToggle } from "./AssistantControls";
import { intents } from "../shared/assistant";
import {
  bands,
  criteria,
  items,
  standard,
  type Breakdown,
  type Item,
  type Qualification,
} from "../shared/qualificacao";
import type { Message } from "../shared/chat";
import { api, path } from "./api";

export const symbols = {
  ambiente: House,
  medidas: Ruler,
  configuracao: PanelsTopLeft,
  material: Palette,
  investimento: Wallet,
  prazo: CalendarDays,
  cidade: MapPin,
  arquivo: Images,
  decisor: Users,
};
type Show = (id: number) => void;
export function Reasons({
  result,
  messages,
  show,
}: {
  result: Breakdown;
  messages: Message[];
  show: Show;
}) {
  const { scores } = result;
  return (
    <div className="reasons">
      {scores && (
        <ul>
          {criteria.map((c) => {
            const pass = scores[c.key] >= c.threshold;
            return (
              <li key={c.key}>
                <strong>{c.label}</strong>
                <span>
                  {String(scores[c.key]).replace(".", ",")} · mínimo{" "}
                  {c.threshold.toFixed(2).replace(".", ",")} · {pass ? "Passou" : "Não passou"}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {[result.evidenceId, result.supportingId].map((id, i) => {
        const msg = messages.find((m) => m.side === "client" && m.id === id);
        return msg ? (
          <button className="evidence" key={id} onClick={() => show(msg.id)}>
            “{msg.text}”
            <strong>
              {i ? "Ver contexto" : "Ver na conversa"} <ArrowUpRight size={14} />
            </strong>
          </button>
        ) : null;
      })}
      <small>
        <Info size={14} />
        Confiança do modelo. A venda depende da negociação.
      </small>
    </div>
  );
}

export function Verdict({
  result,
  messages,
  show,
  open,
  setOpen,
  expanded,
  setExpanded,
}: {
  result: Breakdown;
  messages: Message[];
  show: Show;
  open: boolean;
  setOpen: (value: boolean) => void;
  expanded: boolean;
  setExpanded: (value: boolean) => void;
}) {
  const { scores, category } = result;
  const label = category ? intents[category] : "Revisar";
  const [revealing, setRevealing] = useState(
    () => !!scores && !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    if (!revealing) return;
    const t = setTimeout(() => setRevealing(false), 1100);
    return () => clearTimeout(t);
  }, [revealing]);
  return (
    <section className="verdict" aria-label="Classificação">
      <ModuleToggle
        name="Hocus"
        icon={ScanText}
        summary={label}
        expanded={expanded}
        onToggle={() => setExpanded(!expanded)}
      />
      <div id="body-Hocus" hidden={!expanded}>
        {scores && (
          <div data-tour="hocus-criterios" aria-label="Confiança do modelo" className="signals">
            {criteria.map(({ label, key, threshold }, i) => {
              const n = scores[key],
                pass = n >= threshold,
                Icon = pass ? Check : X;
              return (
                <div
                  key={key}
                  style={{ "--row": i } as CSSProperties}
                  className={pass ? "passed" : "failed"}
                >
                  <span>{label}</span>
                  <meter min="0" max="1" value={n} aria-label={label} />
                  <strong>
                    {(n * 100).toLocaleString("pt-BR", { maximumFractionDigits: 4 })}%
                  </strong>
                  <Icon size={15} aria-label={pass ? "Passou" : "Não passou"} />
                </div>
              );
            })}
          </div>
        )}
        <div aria-live="polite">
          <button
            data-tour="hocus-veredito hocus-motivos"
            className={"seal" + (category ? "" : " revise")}
            aria-expanded={open}
            aria-controls="motivos"
            onClick={() => setOpen(!open)}
          >
            {revealing ? (
              <span>Conferindo critérios…</span>
            ) : (
              <>
                <strong>{label}</strong>
                <span>Motivos</span>
                <ChevronDown size={16} />
              </>
            )}
          </button>
        </div>
        <div id="motivos" hidden={!open}>
          {open && <Reasons result={result} messages={messages} show={show} />}
        </div>
      </div>
    </section>
  );
}

function Confirm({
  item,
  q,
  messages,
  id,
  revision,
  refresh,
  close,
}: {
  item: Item;
  q: Qualification;
  messages: Message[];
  id: string;
  revision: number;
  refresh: () => void;
  close: () => void;
}) {
  const data = q.values[item],
    clients = messages.filter((m) => m.side === "client");
  const [value, setValue] = useState(data.valor ?? "");
  const [source, setSource] = useState(data.messageId ?? clients.at(-1)?.id);
  const [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  const [version] = useState(revision);
  const [fileChecked, setFileChecked] = useState(false);
  return (
    <form
      className="confirm-item"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        setError("");
        try {
          await api(path(id) + "/qualification", {
            key: item,
            revision: version,
            value,
            messageId: source,
            ...(item === "arquivo" ? { fileChecked } : {}),
          });
          refresh();
          close();
        } catch (e) {
          setError((e as Error).message);
          setSaving(false);
        }
      }}
    >
      <label>
        {standard[item][0]}
        <input
          required
          maxLength={180}
          value={value}
          onChange={(e) => setValue(e.currentTarget.value)}
        />
      </label>
      <label>
        Fala de origem
        <select value={source} required onChange={(e) => setSource(Number(e.currentTarget.value))}>
          {clients.map((m, i) => (
            <option key={m.id} value={m.id}>
              {i + 1} · {m.text}
            </option>
          ))}
        </select>
      </label>
      {item === "arquivo" && (
        <label>
          <input
            type="checkbox"
            required
            checked={fileChecked}
            onChange={(e) => setFileChecked(e.currentTarget.checked)}
          />{" "}
          Conferi o arquivo recebido e está legível.
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="choices">
        <button disabled={saving || !value.trim() || !source}>Confirmar</button>
        <button type="button" onClick={close}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function Qualify({
  q,
  show,
  draft,
  selected,
  toggleQuestion,
  expanded,
  setExpanded,
  id,
  messages,
  revision,
  refresh,
}: {
  q: Qualification;
  show: Show;
  draft: string;
  selected: string[];
  toggleQuestion: (text: string) => void;
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
  id: string;
  messages: Message[];
  revision: number;
  refresh: () => void;
}) {
  const [details, setDetails] = useState(false);
  const beforeTour = useRef<boolean | null>(null);
  useEffect(() => {
    const prepare = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== "como-cheguei") return;
      if (beforeTour.current === null) beforeTour.current = details;
      setDetails(true);
    };
    const restore = () => {
      if (beforeTour.current !== null) setDetails(beforeTour.current);
      beforeTour.current = null;
    };
    window.addEventListener("moversa-tour-prepare", prepare);
    window.addEventListener("moversa-tour-end", restore);
    return () => {
      window.removeEventListener("moversa-tour-prepare", prepare);
      window.removeEventListener("moversa-tour-end", restore);
    };
  }, [details]);
  const explanation = useRef<HTMLButtonElement>(null);
  const [edit, setEdit] = useState<Item>();
  const previous = useRef(q.percent);
  const [change, setChange] = useState(0);
  useEffect(() => {
    const difference = q.percent - previous.current;
    previous.current = q.percent;
    if (!difference) return;
    setChange(difference);
    const timer = setTimeout(() => setChange(0), 5200);
    return () => clearTimeout(timer);
  }, [q.percent]);
  const active = items.filter((k) => !q.visit || k !== "medidas"),
    ok = active.filter((k) => q.values[k].status === "ok"),
    missing = active.filter((k) => q.values[k].status !== "ok");
  const band = bands.find((b) => q.percent >= b.min)!;
  const [notice, setNotice] = useState("");
  const [limit, setLimit] = useState(false);
  useEffect(() => setLimit(false), [draft]);
  function toggle() {
    setDetails(!details);

    if (!details) {
      const target = explanation.current;
      // A barra é um atalho para a explicação. O foco deve acompanhar a leitura.
      target?.focus({ preventScroll: true });
      requestAnimationFrame(() => {
        if (target && document.activeElement === target) target.scrollIntoView({ block: "start" });
      });
    }
  }
  return (
    <section className="pocus" aria-label="Qualificação do atendimento">
      <ModuleToggle
        name="Pocus"
        icon={Sparkles}
        expanded={expanded}
        onToggle={() => setExpanded(!expanded)}
      />
      <div id="body-Pocus" hidden={!expanded}>
        <button
          data-tour="qualificacao faixas"
          className="qualification"
          aria-controls={details ? "qualification-details" : undefined}
          style={{ "--band": band.color } as CSSProperties}
          aria-expanded={details}
          onClick={toggle}
        >
          <span aria-live="polite">
            <strong>Qualificação {q.percent}%</strong>
            {change !== 0 && (
              <b>
                {change > 0 ? "+" : ""}
                {change}%
              </b>
            )}
            <span>
              {q.count} de {q.total}
            </span>
          </span>
          <span className="track">
            <span style={{ width: q.percent + "%" }} />
          </span>
          <span>
            <b>{band.label}</b>
            <ChevronDown size={15} />
          </span>
        </button>
        {ok.length > 0 && (
          <div className="chips checked" aria-label="Validados">
            {ok.map((k) => (
              <button
                key={k}
                onClick={() => show(q.values[k].messageId!)}
                title={q.values[k].valor ?? ""}
              >
                <Check size={13} />
                {standard[k][0]}
              </button>
            ))}
          </div>
        )}
        {q.visit && (
          <div className="visit">
            <Ruler size={15} />
            Medidas · será coletado na visita
          </div>
        )}
        {missing.length > 0 && (
          <>
            <h4>
              <CircleHelp size={15} />
              Falta perguntar
            </h4>
            <p className="question-tip" id="question-tip">
              Toque para incluir ou retirar perguntas do rascunho.
            </p>
            <div
              data-tour="perguntas"
              className="chips"
              role="group"
              aria-label="Perguntas para o rascunho"
              aria-describedby="question-tip"
            >
              {missing.map((k) => {
                const [label, question] = standard[k],
                  used = selected.includes(question),
                  manual = !used && draft.includes(question);
                const Icon = symbols[k];
                return (
                  <button
                    key={k}
                    aria-pressed={used}
                    aria-label={label}
                    disabled={manual}
                    title={
                      manual
                        ? "Esta pergunta já está no seu texto."
                        : used
                          ? "Retirar do rascunho"
                          : question
                    }
                    onClick={() => {
                      if (
                        !used &&
                        draft.length + question.length + Number(!!draft && !draft.endsWith("\n")) >
                          2000
                      ) {
                        setLimit(true);
                        return;
                      }
                      setLimit(false);
                      toggleQuestion(question);
                      setNotice(
                        label + (used ? " · removido do rascunho" : " · adicionado ao rascunho"),
                      );
                    }}
                  >
                    <Icon size={14} />
                    {label}
                    {used ? <Minus size={15} /> : manual ? <Check size={15} /> : <Plus size={15} />}
                  </button>
                );
              })}
            </div>
          </>
        )}
        {limit && (
          <p role="alert">
            Encurte o rascunho para acrescentar outra pergunta. O limite é de 2.000 caracteres.
          </p>
        )}
        <div className="sr-only" role="status">
          {notice}
        </div>
        <button
          data-tour="como-cheguei"
          ref={explanation}
          className="explain"
          aria-controls={details ? "qualification-details" : undefined}
          aria-expanded={details}
          onClick={toggle}
        >
          <ClipboardList size={15} />
          Como cheguei aqui
          <ChevronDown size={15} />
        </button>
        {details && (
          <div id="qualification-details" className="breakdown">
            <p>
              Cada item confirmado vale um ponto. {q.count} de {q.total} itens.
            </p>
            {q.changed.length > 0 && (
              <p>Última atualização · {q.changed.map((k) => standard[k][0]).join(", ")}.</p>
            )}
            {active.map((k) => {
              const v = q.values[k];
              const Icon = symbols[k];
              return (
                <div key={k}>
                  <div className="between">
                    <strong>
                      <Icon size={14} />
                      {standard[k][0]}
                    </strong>
                    <button
                      aria-label={"Confirmar ou editar " + standard[k][0]}
                      aria-expanded={edit === k}
                      onClick={() => setEdit(edit === k ? undefined : k)}
                    >
                      {edit === k ? <X size={16} /> : <PenLine size={15} />}
                    </button>
                  </div>
                  <small>
                    {v.status === "ok"
                      ? v.origin === "humano"
                        ? "Confirmado pelo atendente"
                        : "Validado"
                      : v.status === "incerto"
                        ? "Incerto"
                        : "Faltando"}
                  </small>
                  {v.reason && <p>{v.reason}</p>}
                  {v.messageId && (
                    <button className="source-link" onClick={() => show(v.messageId!)}>
                      {v.valor ?? "Ver fala"}
                      <ArrowUpRight size={14} />
                    </button>
                  )}
                  {k === edit && (
                    <Confirm
                      item={k}
                      q={q}
                      id={id}
                      messages={messages}
                      revision={revision}
                      refresh={refresh}
                      close={() => setEdit(undefined)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
