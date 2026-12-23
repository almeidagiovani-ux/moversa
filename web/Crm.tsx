import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Clock3,
  MessageCircle,
  MessagesSquare,
  Search,
  Smartphone,
  ArrowRight,
  PenLine,
  Inbox,
} from "lucide-react";
import {
  labels,
  statuses,
  type Message,
  type Status,
  type Contact,
  type Receipt,
  type Snapshot,
} from "../shared/chat";
import { api, path, useData, type Live } from "./api";
import { Avatar, Composer, Messages } from "./Chat";
import { Assistant } from "./Assistant";
import { blankReply, editReply, toggleQuestion, type ReplyDraft } from "./draft";
import { standard } from "../shared/qualificacao";
import {
  attendReason,
  clock,
  dateLabel,
  duration,
  filters,
  phoneDisplay,
  queue,
  type Filter,
} from "./format";

import { Board } from "./Business";
export function Crm({
  live,
  route,
  tourActive = false,
}: {
  live: Live;
  route: string;
  tourActive?: boolean;
}) {
  const [, requested, sourceId] = route.split("/");
  useEffect(() => {
    if (tourActive && route === "#atendimento") setSelected(undefined);
    else if (requested && route.startsWith("#atendimento/")) setSelected(requested);
  }, [requested, route, tourActive]);
  const { data, error } = useData<Contact[]>("/contacts", live.revision);
  const [selected, setSelected] = useState<string>();
  const [filter, setFilter] = useState<Filter>("Todas");
  const [search, setSearch] = useState("");
  const [now, setNow] = useState(Date.now);
  const [drafts, setDrafts] = useState<Record<string, ReplyDraft>>(() => {
    try {
      const saved = sessionStorage.getItem("moversa-tour-drafts");
      if (saved && sessionStorage.getItem("moversa-tour-active") !== "1")
        sessionStorage.removeItem("moversa-tour-drafts");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const draftRef = useRef(drafts);
  draftRef.current = drafts;
  useEffect(() => {
    const save = () =>
      sessionStorage.setItem("moversa-tour-drafts", JSON.stringify(draftRef.current));
    window.addEventListener("moversa-tour-start", save);
    return () => window.removeEventListener("moversa-tour-start", save);
  }, []);
  useEffect(() => {
    if (tourActive) sessionStorage.setItem("moversa-tour-drafts", JSON.stringify(drafts));
  }, [tourActive, drafts]);
  function updateDraft(id: string, edit: (draft: ReplyDraft) => ReplyDraft) {
    setDrafts((prev) => ({ ...prev, [id]: edit(prev[id] ?? blankReply) }));
  }
  const [reports, setReports] = useState<Record<string, Snapshot>>({});
  const [narrow, setNarrow] = useState(matchMedia("(max-width:720px)").matches);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 15000);
    const mq = matchMedia("(max-width:720px)");
    const resize = () => setNarrow(mq.matches);
    mq.addEventListener("change", resize);
    return () => {
      clearInterval(interval);
      mq.removeEventListener("change", resize);
    };
  }, []);
  const visible = queue(data ?? [], search, filter);
  const waiting = queue(data ?? [], "", "Aguardando");
  const next = waiting[0];
  const unread = data?.filter((c) => c.unread > 0).length ?? 0;
  const contact = data?.find((c) => c.id === selected);
  const open = (id: string) => {
    location.hash = "#atendimento/" + id;
    setSelected(id);
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>(narrow ? ".back" : ".chat-top")
        ?.focus({ preventScroll: true }),
    );
  };
  if (route.split("/")[0] === "#negocios")
    return (
      <Board
        live={live}
        target={requested}
        compose={(id, text) => {
          updateDraft(id, (draft) => {
            const alreadyAsked = Object.values(standard)
              .map((entry) => entry[1])
              .find((question) => draft.text.includes(question) && text.includes(question));
            const insertion =
              alreadyAsked && text !== alreadyAsked ? text.replace(alreadyAsked, "").trim() : text;
            return draft.text.includes(insertion) ? draft : toggleQuestion(draft, insertion);
          });
          open(id);
        }}
      />
    );
  return (
    <main className={"crm" + (contact ? " opened" : "")}>
      <aside className="inbox" aria-label="Fila de atendimento">
        <div className="inset">
          <div className="between">
            <h1 data-tour="fila-resumo">Conversas</h1>
            <span className="count" aria-live="polite">
              {visible.length}
              <span className="sr-only"> conversas nesta seleção</span>
            </span>
          </div>
          <label data-tour="busca" className="search">
            <Search size={18} />
            <input
              type="search"
              aria-label="Buscar nome ou telefone"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nome ou telefone"
            />
          </label>
          <div data-tour="filtros" className="filters" role="group" aria-label="Filtrar conversas">
            {filters.map((f) => (
              <button key={f} aria-pressed={f === filter} onClick={() => setFilter(f)}>
                {f}
              </button>
            ))}
          </div>
          {filter === "Aguardando" && (
            <p className="hint">Orçamentos e medições primeiro, depois a maior espera.</p>
          )}
        </div>
        {error ? (
          <div className="notice" role="alert">
            {error}
            <button className="action" onClick={live.refresh}>
              Tentar novamente
            </button>
          </div>
        ) : !data ? (
          <p className="notice">Carregando conversas…</p>
        ) : (
          !visible.length && (
            <div className="notice">
              {!data.length
                ? "Quando um cliente escrever, a conversa aparecerá aqui."
                : "Nenhuma conversa neste filtro."}
              {!data.length ? (
                <a className="action" href="/simulador">
                  Abrir simulador
                </a>
              ) : (
                <button
                  className="action secondary"
                  onClick={() => {
                    setFilter("Todas");
                    setSearch("");
                  }}
                >
                  Mostrar todas
                </button>
              )}
            </div>
          )
        )}
        <div className="list">
          {visible.map((c) => (
            <button
              key={c.id}
              id={"contact-" + c.id}
              className="contact"
              aria-current={c.id === selected}
              onClick={() => open(c.id)}
            >
              <Avatar name={c.name} />
              <span className="who">
                <span className="between gap-2">
                  <strong className="truncate">{c.name}</strong>
                  <time dateTime={c.updatedAt}>
                    {dateLabel(c.updatedAt) === "Hoje"
                      ? clock(c.updatedAt)
                      : dateLabel(c.updatedAt)}
                  </time>
                </span>
                {drafts[c.id]?.text.trim() ? (
                  <span className="last truncate block">
                    <span className="font-bold text-[#95411b]">
                      <PenLine className="mr-1 inline" size={13} />
                      Rascunho ·{" "}
                    </span>
                    {drafts[c.id]?.text}
                  </span>
                ) : (
                  <span className="last truncate block">{c.lastText}</span>
                )}
                {filter === "Aguardando" && attendReason(c, now) && (
                  <span className="reason truncate block">{attendReason(c, now)}</span>
                )}
                <span className="between gap-1">
                  <span className={"tag " + c.status}>{labels[c.status]}</span>
                  {c.waitingSince && (
                    <span className="wait" title="Aguardando resposta">
                      <Clock3 size={13} />
                      <span className="sr-only">Aguardando </span>
                      {duration(c.waitingSince, now)}
                    </span>
                  )}
                  {c.unread > 0 && (
                    <span className="unread">
                      {c.unread}
                      <span className="sr-only"> não lidas</span>
                    </span>
                  )}
                </span>
              </span>
            </button>
          ))}
        </div>
      </aside>
      {contact ? (
        <Thread
          key={contact.id}
          sourceId={contact.id === requested ? Number(sourceId) : undefined}
          contact={contact}
          tourActive={tourActive}
          report={reports[contact.id]}
          remember={(report) => setReports((current) => ({ ...current, [contact.id]: report }))}
          live={live}
          back={() => {
            location.hash = "#atendimento";
            setSelected(undefined);
            requestAnimationFrame(() => {
              (
                document.getElementById("contact-" + contact.id) ??
                document.querySelector<HTMLInputElement>(".search input")
              )?.focus();
            });
          }}
          reply={drafts[contact.id] ?? blankReply}
          setDraft={(text) => updateDraft(contact.id, (d) => editReply(d, text))}
          toggle={(question) => updateDraft(contact.id, (d) => toggleQuestion(d, question))}
        />
      ) : (
        <section className="empty min-w-0 overflow-y-auto">
          {!next && (
            <div className="empty-mark">
              <MessagesSquare size={38} />
            </div>
          )}
          {error ? (
            <h2>Fila indisponível</h2>
          ) : !data ? (
            <p>Carregando fila…</p>
          ) : next ? (
            <div className="w-full max-w-[570px] text-left">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-primary">
                <Inbox size={18} />
                Fila de atendimento
              </div>
              <h2 className="text-balance">
                {waiting.length === 1
                  ? "Uma pessoa aguarda resposta"
                  : waiting.length + " pessoas aguardam resposta"}
              </h2>
              <div className="mt-2 mb-6 text-muted">
                {unread === 1 ? "Uma conversa não lida" : unread + " conversas não lidas"} ·{" "}
                {data.filter((c) => c.status === "serving").length} em atendimento
              </div>
              <div className="rounded-3xl border border-line bg-white p-6 shadow-[0_10px_32px_#143e2910]">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-1">
                  <span className="text-[13px] font-bold text-muted">Atenda primeiro</span>
                  <span className="flex items-center gap-1.5 rounded-full bg-[#fff1e9] px-3 py-1 text-[13px] font-semibold text-[#95411b]">
                    <Clock3 size={15} />
                    {duration(next.waitingSince!, now)}
                  </span>
                </div>
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={next.name} />
                  <div className="min-w-0">
                    <h3 className="truncate">{next.name}</h3>
                    <span className="text-[13px] text-muted">{labels[next.status]}</span>
                  </div>
                </div>
                <p className="attend-reason">{attendReason(next, now)}</p>
                <blockquote className="mt-4 mb-3 line-clamp-3 border-l-2 border-accent pl-4 leading-relaxed text-ink [overflow-wrap:anywhere]">
                  {next.lastText}
                </blockquote>
                <button className="action next-contact" onClick={() => open(next.id)}>
                  Atender {next.name.split(" ")[0]} <ArrowRight size={18} />
                </button>
              </div>
            </div>
          ) : (
            <>
              <h2>{data?.length ? "Fila em dia" : "Sua primeira conversa"}</h2>
              <p>
                {data?.length
                  ? "Nenhum cliente está esperando uma resposta."
                  : "Envie uma mensagem de teste pelo simulador para começar."}
              </p>
            </>
          )}
          <a
            className={next ? "another" : "action"}
            href="/simulador"
            target="_blank"
            rel="noreferrer"
          >
            <Smartphone size={18} />
            Simulador em outra aba
          </a>
        </section>
      )}
    </main>
  );
}

function Thread({
  sourceId,
  contact,
  tourActive,
  report,
  remember,
  live,
  back,
  reply,
  toggle,
  setDraft,
}: {
  sourceId?: number;
  contact: Contact;
  tourActive: boolean;
  report?: Snapshot;
  remember: (report: Snapshot) => void;
  live: Live;
  back: () => void;
  reply: ReplyDraft;
  toggle: (question: string) => void;
  setDraft: (text: string) => void;
}) {
  const draft = reply.text;
  const input = useRef<HTMLTextAreaElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [focus, setFocus] = useState<number>();
  const url = path(contact.id);
  const { data: items, error: failed } = useData<Message[]>(url + "/messages", live.revision);
  const last = items?.at(-1)?.id;
  const ready = !!items;
  useEffect(() => {
    if (ready && sourceId) {
      setExpanded(false);
      setFocus(sourceId);
    }
  }, [ready, sourceId]);
  const [visible, setVisible] = useState(!document.hidden);
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  useEffect(() => {
    if (last && contact.unread && visible && !tourActive)
      void api(url + "/read", { through: last }).catch(() =>
        setError("Não foi possível registrar a leitura."),
      );
  }, [last, contact.unread, url, visible, tourActive]);
  useEffect(() => {
    if (!focus) return;
    const timer = setTimeout(() => setFocus(undefined), 2600);
    return () => clearTimeout(timer);
  }, [focus]);
  async function change(status: Status) {
    setBusy(true);
    setError("");
    try {
      await api(url + "/status", { status }, "PATCH");
      live.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="workspace">
      <section className="chat" aria-label={"Conversa com " + contact.name}>
        <div
          data-tour="conversa"
          className="chat-top"
          tabIndex={-1}
          aria-label={"Atendendo " + contact.name}
        >
          <button className="back" aria-label="Voltar à fila" onClick={back}>
            <ArrowLeft size={21} />
          </button>
          <Avatar name={contact.name} />
          <div className="name min-w-0">
            <strong className="truncate block">{contact.name}</strong>
            <span className="channel">
              <MessageCircle size={14} />
              {phoneDisplay(contact.phone)}
            </span>
          </div>
          <select
            data-tour="status"
            className={"status " + contact.status}
            value={contact.status}
            onChange={(e) => void change(e.target.value as Status)}
            disabled={busy}
            aria-label="Status do atendimento"
          >
            {statuses.map((s) => (
              <option key={s} value={s}>
                {labels[s]}
              </option>
            ))}
          </select>
        </div>
        {(failed || error) && (
          <div role="alert">
            {failed || error}{" "}
            <button
              className="underline"
              onClick={() => {
                setError("");
                live.refresh();
              }}
            >
              Atualizar
            </button>
          </div>
        )}
        {items ? (
          <Messages items={items} focus={focus} />
        ) : (
          <div className="notice flex-1">{!failed && "Carregando histórico…"}</div>
        )}
      </section>
      <Assistant
        live={live}
        report={report}
        setReport={remember}
        expanded={expanded}
        setExpanded={setExpanded}
        id={contact.id}
        items={items ?? []}
        draft={draft}
        show={setFocus}
        selected={reply.inserted.map((entry) => entry.question)}
        toggleQuestion={toggle}
        insert={(text) => {
          setDraft(text);
          input.current?.focus();
        }}
      />
      <Composer
        onWrite={() => setExpanded(false)}
        draft={draft}
        setDraft={setDraft}
        input={input}
        submit={async (text, requestId) => {
          const item = await api<Receipt>(url + "/messages", { text, requestId });
          live.refresh();
          return item;
        }}
      />
    </div>
  );
}
