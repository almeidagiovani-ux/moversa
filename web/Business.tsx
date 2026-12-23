import { useState, useRef, useEffect, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CalendarDays,
  Wallet,
  ArrowUpRight,
  BriefcaseBusiness,
  Check,
  CircleCheck,
  Clock3,
  Columns3,
  FileText,
  PenLine,
  Hourglass,
  ArrowRight,
  Plus,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import {
  fields,
  stages,
  titles,
  reasons,
  commercial,
  type Field,
  type Stage,
  type Deal,
  type Fact,
  type Sheet,
} from "../shared/business";
import { intents, type Intent } from "../shared/assistant";
import type { Message } from "../shared/chat";
import { Disclosure } from "./AssistantControls";
import { api, path, useData, type Live } from "./api";
import { clock, duration } from "./format";
import { Avatar } from "./Chat";
import { bands, standard } from "../shared/qualificacao";
import { laneTotal } from "../shared/commercial";

function Dialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="dialog-label" className="edit-dialog" onCancel={close}>
      <div className="between">
        <h2 id="dialog-label">{title}</h2>
        <button aria-label="Fechar janela" onClick={close}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
type EditorProps = {
  id: string;
  items: Message[];
  sheet: Sheet;
  create: boolean;
  close: () => void;
  refresh: () => void;
};
function Editor({ id, items, create, sheet, close, refresh }: EditorProps) {
  const [initial] = useState(sheet);
  const clients = items.filter((m) => m.side === "client");
  const [facts, setFacts] = useState(() =>
    fields.map((field) => {
      const f = initial.facts.find((f) => f.state === "current" && f.field === field);
      return {
        field,
        value: f?.value ?? "",
        category: f?.category ?? initial.report?.category ?? "",
        messageId: f?.messageId ?? initial.report?.evidenceId ?? clients.at(-1)!.id,
      };
    }),
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const kind = facts[0]!.category;
  const classification =
    initial.report?.category ??
    initial.facts.find((f) => f.field === "intencao" && f.origin === "ia" && f.state === "current")
      ?.category;
  const update = (field: Field, patch: Partial<(typeof facts)[number]>) =>
    setFacts((rows) => rows.map((f) => (f.field === field ? { ...f, ...patch } : f)));
  return (
    <Dialog title={create ? "Criar negócio" : "Editar ficha"} close={close}>
      <p>
        {create ? "O negócio começa em Lead. " : ""}Confirme os dados e indique a fala de origem. A
        IA só poderá sugerir alterações nos campos salvos.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          const entries = facts
            .filter((f) => !!f.value.trim())
            .map(({ field, value, category, messageId }) => ({
              field,
              value,
              messageId,
              ...(field === "intencao" ? { category } : {}),
            }));
          try {
            await api(path(id) + (create ? "/deals" : "/sheet"), {
              revision: initial.revision,
              facts: entries,
            });
            refresh();
            close();
          } catch (e) {
            setError((e as Error).message);
            setBusy(false);
          }
        }}
      >
        <label>
          Tipo de pedido
          <select
            required
            value={kind}
            onChange={(e) => {
              const category = e.currentTarget.value as Intent;
              update("intencao", {
                category,
                ...(!facts[0]!.value || Object.values(intents).some((s) => s === facts[0]!.value)
                  ? { value: intents[category] ?? "" }
                  : {}),
              });
            }}
          >
            <option value="">Escolha a intenção</option>
            {Object.entries(intents).map(([value, label]) => (
              <option
                key={value}
                value={value}
                disabled={
                  ((create || !!initial.dealId) && !commercial(value as Intent)) ||
                  (!!classification && !commercial(classification) && commercial(value as Intent))
                }
              >
                {label}
              </option>
            ))}
          </select>
        </label>
        {facts.map((f) => (
          <div className="edit-field" key={f.field}>
            <label>
              {titles[f.field]}
              <input
                required={
                  f.field === "intencao" ||
                  initial.facts.some((v) => v.field === f.field && v.state === "current")
                }
                value={f.value}
                onChange={(e) => update(f.field, { value: e.currentTarget.value })}
                maxLength={460}
                placeholder={f.field === "intencao" ? "O que o cliente pediu?" : "A confirmar"}
              />
            </label>
            {f.value.trim() && (
              <label className="source-select">
                Origem de {titles[f.field].toLowerCase()}
                <select
                  value={f.messageId}
                  onChange={(e) => update(f.field, { messageId: Number(e.currentTarget.value) })}
                >
                  {clients.map((m, i) => (
                    <option key={m.id} value={m.id}>
                      {i + 1} · {clock(m.createdAt)} · {m.text}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        ))}
        {error && <p role="alert">{error}</p>}
        <div className="controls">
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button
            className="action"
            disabled={
              busy ||
              !kind ||
              !facts[0]!.value.trim() ||
              facts.some((f) => f.value.length > 0 && !f.value.trim())
            }
          >
            {busy ? "Salvando…" : create ? "Confirmar negócio" : "Salvar ficha"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function Suggestions({
  id,
  rows,
  refresh,
  open,
}: {
  id: string;
  rows: Fact[];
  refresh: () => void;
  open: (message: number) => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function decide(factId: number, accept: boolean) {
    setError("");
    setBusy(true);
    try {
      await api(path(id) + "/suggestions", { factId, accept });
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!rows.length) return null;
  return (
    <details className="proposals">
      <summary>
        <Sparkles size={15} />
        {rows.length} {rows.length === 1 ? "sugestão" : "sugestões"}
      </summary>
      {rows.map((r) => (
        <div key={r.id}>
          <strong>{titles[r.field]}</strong>
          <button className="suggest-value" onClick={() => open(r.messageId)}>
            “{r.value}” <ArrowUpRight size={14} />
          </button>
          <div className="choices">
            <button disabled={busy} onClick={() => decide(r.id, true)}>
              Aceitar
            </button>
            <button disabled={busy} onClick={() => decide(r.id, false)}>
              Descartar
            </button>
          </div>
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}

export function FilePanel({
  id,
  sheet,
  items,
  open,
  refresh,
}: {
  id: string;
  sheet: Sheet;
  items: Message[];
  open: (message: number) => void;
  refresh: () => void;
}) {
  const [editing, setEditing] = useState<"create" | "edit">();
  const current = sheet.facts.filter((f) => f.state === "current");
  const history = sheet.facts.filter((f) => f.state === "previous");
  const latest = items.find((m) => m.id === sheet.report?.through);
  const intent = current.find((f) => f.field === "intencao");
  const eligible =
    commercial(intent?.category) && (!sheet.report?.category || commercial(sheet.report.category));
  const [lit, setLit] = useState<number[]>([]);
  const last = useRef(sheet.facts[0]?.id ?? 0);
  useEffect(() => {
    const prev = last.current;
    last.current = sheet.facts[0]?.id ?? 0;
    if (last.current <= prev) return;
    setLit(sheet.facts.filter((f) => f.id > prev).map((f) => f.id));
  }, [sheet.facts]);
  useEffect(() => {
    if (lit.length) {
      const t = setTimeout(() => setLit([]), 4600);
      return () => clearTimeout(t);
    }
  }, [lit]);
  return (
    <section className="client-file" aria-label="Ficha do cliente">
      <div className="between">
        <h3 data-tour="ficha correcao humano-protegido historico-ficha criar-negocio">
          <FileText size={17} />
          Ficha do cliente
        </h3>
        <button title="Editar ficha" aria-label="Editar ficha" onClick={() => setEditing("edit")}>
          <PenLine size={15} /> Editar
        </button>
      </div>
      <div className="stamp" role="status">
        {latest
          ? "Atualizada até " + clock(latest.createdAt)
          : current.length
            ? "Dados confirmados manualmente"
            : "Preencha a ficha com base na conversa."}
      </div>
      {fields.map((field) => {
        const f = current.find((f) => f.field === field);
        if (!f || field === "resumo") return null;
        return (
          <button
            key={field}
            className={"quote" + (lit.includes(f.id) ? " changed" : "")}
            onClick={() => open(f.messageId)}
          >
            <span>
              {titles[field]}{" "}
              {f.origin === "humano" && (
                <small>
                  <Check size={12} />
                  Confirmado
                </small>
              )}
            </span>
            <strong>
              {f.category ? intents[f.category] : f.value}
              <ArrowUpRight size={15} />
            </strong>
            {f.category && f.value !== intents[f.category] && <span>{f.value}</span>}
          </button>
        );
      })}
      <Suggestions
        id={id}
        rows={sheet.facts.filter((f) => f.state === "pending")}
        refresh={refresh}
        open={open}
      />
      {sheet.dealId ? (
        <a href={"#negocios/" + sheet.dealId} className="action secondary">
          <Columns3 size={17} />
          Ver negócio
        </a>
      ) : eligible ? (
        <button className="action" onClick={() => setEditing("create")}>
          <Plus size={17} />
          Criar negócio
        </button>
      ) : !current.length ? (
        <button className="action secondary" onClick={() => setEditing("edit")}>
          Preencher ficha
        </button>
      ) : (
        <p className="fine">Este pedido fica no Atendimento.</p>
      )}
      {history.length > 0 && (
        <Disclosure className="history" title="Histórico da ficha" icon={Clock3}>
          {history.map((f) => (
            <button key={f.id} className="quote" onClick={() => open(f.messageId)}>
              <span>
                {titles[f.field]} · {clock(f.createdAt)}
              </span>
              <strong>
                {f.value}
                <ArrowUpRight size={14} />
              </strong>
            </button>
          ))}
        </Disclosure>
      )}
      {editing && (
        <Editor
          id={id}
          sheet={sheet}
          items={items}
          create={editing === "create"}
          close={() => setEditing(undefined)}
          refresh={refresh}
        />
      )}
    </section>
  );
}

function Card({
  deal,
  live,
  now,
  locate,
  compose,
}: {
  deal: Deal;
  live: Live;
  now: number;
  locate: (id: string, stage: Stage) => void;
  compose: (id: string, text: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [loss, setLoss] = useState(false);
  const [win, setWin] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [selectedStage, setSelectedStage] = useState(deal.stage);
  const [reason, setReason] = useState<(typeof reasons)[number]>();
  const [detail, setDetail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const link = "#atendimento/" + deal.contactId;
  const closed = deal.stage === "Ganho" || deal.stage === "Perdido";
  const qualification = deal.qualification;
  const pendingItems = deal.missingItems;
  const band = qualification && bands.find((item) => qualification.percent >= item.min);
  const cold = deal.coldDays;
  useEffect(() => setSelectedStage(deal.stage), [deal.stage]);
  async function move(stage: Stage) {
    setBusy(true);
    setError("");
    try {
      await api(
        "/deals/" + deal.id,
        {
          stage,
          from: deal.stage,
          ...(stage === "Perdido" ? { reason, ...(reason === "Outro" ? { detail } : {}) } : {}),
        },
        "PATCH",
      );
      setLoss(false);
      setWin(false);
      live.refresh();
      locate(deal.id, stage);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function reopen() {
    setBusy(true);
    setError("");
    try {
      const result = await api<{ stage: Stage }>("/deals/" + deal.id + "/reopen", {}, "POST");
      setReopening(false);
      live.refresh();
      locate(deal.id, result.stage);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article
      data-tour="cartao mudar-etapa conversa-vs-negocio"
      className={"deal-card" + (expanded ? " full-card" : "")}
      id={"deal-" + deal.id}
      tabIndex={-1}
      aria-label={deal.name}
    >
      <div className="card-header">
        <a href={link} className="card-name">
          <Avatar name={deal.name} />
          <span>
            <strong>{deal.name}</strong>
            <span className="age">
              <Clock3 size={12} />
              {duration(deal.stageSince, now) === "agora"
                ? "Entrou agora"
                : duration(deal.stageSince, now) + " na etapa"}
            </span>
          </span>
        </a>
        <button
          aria-expanded={expanded}
          aria-label={(expanded ? "Recolher detalhes de " : "Ver detalhes de ") + deal.name}
          onClick={() => setExpanded(!expanded)}
        >
          <ChevronDown size={17} />
        </button>
      </div>
      <Suggestions
        id={deal.contactId}
        rows={deal.pending}
        refresh={live.refresh}
        open={(m) => {
          location.hash = link + "/" + m;
        }}
      />
      {!closed && qualification?.applies && band && (
        <div
          data-tour="pendentes-cartao"
          className="deal-qualification"
          style={{ color: band.color }}
        >
          <strong>
            {qualification.count} de {qualification.total} · {band.label}
          </strong>
          <div className="deal-progress">
            <span style={{ width: qualification.percent + "%", background: band.color }} />
          </div>
          <div className="deal-questions">
            {pendingItems.slice(0, 2).map((key) => (
              <button key={key} onClick={() => compose(deal.contactId, standard[key][1])}>
                {standard[key][0]}
              </button>
            ))}
          </div>
        </div>
      )}
      {!closed && !qualification?.applies && (
        <p className="deal-unavailable">Qualificação indisponível · confira a ficha.</p>
      )}
      {cold !== null && (
        <div data-tour="esfriando" className="deal-cold">
          <span>
            <Hourglass size={13} aria-hidden="true" />
            Esfriando há {cold} dias
          </span>
          <button
            aria-label="Retomar conversa"
            onClick={() => compose(deal.contactId, deal.followUp)}
          >
            Retomar
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        </div>
      )}
      <div className="card-values">
        {fields.map((field) => {
          const f = deal.facts.find((f) => f.field === field);
          if (field === "resumo" && (!expanded || !f)) return null;
          const short = field === "investimento" || field === "prazo";
          const prefix =
            field === "investimento" ? (
              <Wallet size={13} />
            ) : field === "prazo" ? (
              <CalendarDays size={13} />
            ) : null;
          const label = f?.category ? intents[f.category] : titles[field];
          const body = (
            <>
              <span>
                {prefix}
                {label}
              </span>
              {f ? <strong>{f.value}</strong> : <em>A confirmar</em>}
            </>
          );
          return f ? (
            <a
              className={"card-value " + field}
              key={field}
              href={link + "/" + f.messageId}
              title={f.value}
            >
              {body}
              {!short && <ArrowUpRight size={13} />}
            </a>
          ) : (
            <div key={field} className={"card-value " + field}>
              {body}
            </div>
          );
        })}
      </div>
      {expanded && (
        <a className="inspect" href={link}>
          Conferir ficha <ArrowUpRight size={15} />
        </a>
      )}
      {closed ? (
        <>
          <div className="closed-note">
            {deal.lostReason ?? (
              <>
                <CircleCheck size={16} /> Negócio ganho
              </>
            )}
          </div>
          <button className="reopen" disabled={busy} onClick={() => setReopening(true)}>
            <RotateCcw size={15} />
            Reabrir negócio
          </button>
        </>
      ) : (
        <div className="controls">
          <select
            aria-label={"Etapa de " + deal.name}
            value={selectedStage}
            disabled={busy}
            onChange={(e) => setSelectedStage(e.currentTarget.value as Stage)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setSelectedStage(deal.stage);
            }}
          >
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <button
            aria-label="Aplicar"
            title="Aplicar etapa"
            disabled={busy || selectedStage === deal.stage}
            onClick={() => {
              if (selectedStage === "Perdido") {
                setReason(undefined);
                setDetail("");
                setLoss(true);
              } else if (selectedStage === "Ganho") setWin(true);
              else void move(selectedStage);
            }}
          >
            <Check size={17} aria-hidden="true" />
            <span className="apply-label">Aplicar</span>
          </button>
        </div>
      )}
      {error && !loss && <p role="alert">{error}</p>}
      {loss && (
        <Dialog title="Por que o negócio foi perdido?" close={() => setLoss(false)}>
          <p>{deal.name} · Escolha um motivo para concluir.</p>
          <div className="loss-choices">
            {reasons.map((r) => (
              <button key={r} aria-pressed={reason === r} onClick={() => setReason(r)}>
                {r}
              </button>
            ))}
          </div>
          {reason === "Outro" && (
            <label>
              Motivo curto
              <input value={detail} maxLength={100} onChange={(e) => setDetail(e.target.value)} />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="controls">
            <button onClick={() => setLoss(false)}>Cancelar</button>
            <button
              className="action"
              disabled={!reason || (reason === "Outro" && !detail.trim()) || busy}
              onClick={() => move("Perdido")}
            >
              Confirmar perda
            </button>
          </div>
        </Dialog>
      )}
      {win && (
        <Dialog title="Confirmar negócio ganho?" close={() => setWin(false)}>
          <p>Confirme que o negócio de {deal.name} foi ganho.</p>
          {error && <p role="alert">{error}</p>}
          <div className="controls">
            <button onClick={() => setWin(false)}>Cancelar</button>
            <button className="action" disabled={busy} onClick={() => void move("Ganho")}>
              Confirmar ganho
            </button>
          </div>
        </Dialog>
      )}
      {reopening && (
        <Dialog title="Reabrir negócio?" close={() => setReopening(false)}>
          <p>O negócio de {deal.name} voltará à etapa anterior ao encerramento.</p>
          {error && <p role="alert">{error}</p>}
          <div className="controls">
            <button onClick={() => setReopening(false)}>Cancelar</button>
            <button className="action" disabled={busy} onClick={() => void reopen()}>
              Confirmar reabertura
            </button>
          </div>
        </Dialog>
      )}
    </article>
  );
}

export function Board({
  live,
  target,
  compose,
}: {
  live: Live;
  target?: string;
  compose: (id: string, text: string) => void;
}) {
  const [now, setNow] = useState(Date.now);
  const { data, error } = useData<Deal[]>(
    "/deals",
    live.revision + Math.floor(now / 60000) * 100000,
  );
  const [locationRequest, locate] = useState<{ id: string; stage?: Stage } | null>(
    target ? { id: target } : null,
  );
  const lanes = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  useEffect(() => {
    const el = lanes.current;
    if (!el) return;
    function measure() {
      if (el)
        setEdges({
          start: el.scrollLeft < 1,
          end: el.scrollWidth - el.clientWidth - el.scrollLeft < 2,
        });
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.addEventListener("scroll", measure);
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [!!data]);
  function step(sign: number) {
    const el = lanes.current;
    if (!el) return;
    const [first, second] = el.children;
    if (first && second)
      el.scrollBy({
        left: sign * (second.getBoundingClientRect().x - first.getBoundingClientRect().x),
      });
  }
  useEffect(() => {
    if (
      !locationRequest ||
      !data?.some(
        (d) =>
          d.id === locationRequest.id &&
          (!locationRequest.stage || d.stage === locationRequest.stage),
      )
    )
      return;
    const el = document.getElementById("deal-" + locationRequest.id);
    el?.scrollIntoView({ inline: "nearest", block: "nearest" });
    el?.focus({ preventScroll: true });
    locate(null);
  }, [locationRequest, data]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  return (
    <main className="board">
      <div className="board-title">
        <div>
          <h1 data-tour="quadro">
            <BriefcaseBusiness size={26} />
            Negócios
          </h1>
          <p>Abra um valor para conferir a fala do cliente.</p>
        </div>
        {(!edges.start || !edges.end) && (
          <div className="scroll-controls">
            <button aria-label="Etapas anteriores" disabled={edges.start} onClick={() => step(-1)}>
              <ChevronLeft size={19} />
            </button>
            <button aria-label="Próximas etapas" disabled={edges.end} onClick={() => step(1)}>
              <ChevronRight size={19} />
            </button>
          </div>
        )}
      </div>
      {error ? (
        <p role="alert">
          {error} <button onClick={live.refresh}>Atualizar</button>
        </p>
      ) : !data ? (
        <p role="status">Carregando negócios…</p>
      ) : (
        <div ref={lanes} className="lanes" tabIndex={0} aria-label="Etapas dos negócios">
          {stages.map((stage) => {
            const cards = data.filter((d) => d.stage === stage);
            return (
              <section className="lane" key={stage} aria-label={stage}>
                <h2>
                  {stage}
                  <span>{cards.length}</span>
                </h2>
                <p data-tour="valor-funil" className="lane-total">
                  {laneTotal(cards.map((d) => d.investmentAmount))}
                </p>
                {cards.length ? (
                  cards.map((d) => (
                    <Card
                      key={d.id}
                      deal={d}
                      live={live}
                      now={now}
                      compose={compose}
                      locate={(id, stage) => locate({ id, stage })}
                    />
                  ))
                ) : (
                  <div className="no-deal">
                    {stage === "Lead"
                      ? "Crie um negócio pela ficha no Atendimento."
                      : "Nenhum negócio"}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
