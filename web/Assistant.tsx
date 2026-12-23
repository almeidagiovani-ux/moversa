import {
  ChevronDown,
  FileText,
  History,
  PenLine,
  RefreshCw,
  ScanText,
  Sparkles,
  LoaderCircle,
  Play,
  ListChecks,
  Check,
  MessageSquarePlus,
} from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { Disclosure, hasContent } from "./AssistantControls";
import { FilePanel } from "./Business";
import { Verdict, Qualify } from "./Insights";
import { Timeline } from "./Timeline";
import type { Sheet } from "../shared/business";
import { intents } from "../shared/assistant";
import type { Capabilities, Message, Snapshot } from "../shared/chat";
import { api, path, useData, type Live } from "./api";

type Props = {
  live: Live;
  report?: Snapshot;
  setReport: (v: Snapshot) => void;
  expanded: boolean;
  setExpanded: (open: boolean) => void;
  id: string;
  items: Message[];
  draft: string;
  insert: (text: string) => void;
  selected: string[];
  toggleQuestion: (question: string) => void;
  show: (id: number) => void;
};
export function Assistant({
  live,
  id,
  items,
  draft,
  insert,
  selected,
  toggleQuestion,
  show,
  expanded,
  setExpanded,
  report,
  setReport,
}: Props) {
  const [loading, setLoading] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const [history, setHistory] = useState(false);
  const [error, setError] = useState("");
  const [openFor, setOpenFor] = useState<number>();
  // Hocus começa recolhido: o veredito fica no título e a qualificação aparece primeiro.
  const [expandedHocus, setExpandedHocus] = useState(false);
  const [expandedPocus, setExpandedPocus] = useState(true);
  const tourPrevious = useRef<{
    expanded: boolean;
    history: boolean;
    hocus: boolean;
    pocus: boolean;
  } | null>(null);
  useEffect(() => {
    const prepare = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (!tourPrevious.current)
        tourPrevious.current = { expanded, history, hocus: expandedHocus, pocus: expandedPocus };
      setExpanded(true);
      setHistory(["linha-tempo", "imutavel", "automacao", "superada", "bloqueio"].includes(id));
      setExpandedHocus(true);
      setExpandedPocus(true);
    };
    const restore = () => {
      const previous = tourPrevious.current;
      if (!previous) return;
      setExpanded(previous.expanded);
      setHistory(previous.history);
      setExpandedHocus(previous.hocus);
      setExpandedPocus(previous.pocus);
      tourPrevious.current = null;
    };
    window.addEventListener("moversa-tour-prepare", prepare);
    window.addEventListener("moversa-tour-end", restore);
    return () => {
      window.removeEventListener("moversa-tour-prepare", prepare);
      window.removeEventListener("moversa-tour-end", restore);
    };
  }, [expanded, history, expandedHocus, expandedPocus, setExpanded]);
  const [done, setDone] = useState<number>();
  const { data: cap, error: capError } = useData<Capabilities>("/assistant", live.revision);
  const available = cap && (cap.jev || cap.openRouter);
  const { data: sheet, error: sheetError } = useData<Sheet>(path(id) + "/sheet", live.revision);
  const last = items.findLast((m) => m.side === "client");
  const saved = sheet?.report;
  const fresh = saved && saved.through >= (report?.through ?? 0) ? saved : report;
  const motivesBeforeTour = useRef<number | null | undefined>(undefined);
  useEffect(() => {
    const prepare = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== "hocus-motivos" || !fresh) return;
      if (motivesBeforeTour.current === undefined) motivesBeforeTour.current = openFor ?? null;
      setOpenFor(fresh.through);
    };
    const restore = () => {
      if (motivesBeforeTour.current !== undefined)
        setOpenFor(motivesBeforeTour.current ?? undefined);
      motivesBeforeTour.current = undefined;
    };
    window.addEventListener("moversa-tour-prepare", prepare);
    window.addEventListener("moversa-tour-end", restore);
    return () => {
      window.removeEventListener("moversa-tour-prepare", prepare);
      window.removeEventListener("moversa-tour-end", restore);
    };
  }, [fresh, openFor]);
  const open = !!fresh && openFor === fresh.through;
  const setOpen = (value: boolean) => setOpenFor(value ? fresh?.through : undefined);
  const behind = !!fresh && !!last && fresh.through < last.id;
  const example = fresh?.recorded && !behind;
  const label = fresh?.category ? intents[fresh.category] : "";
  const q = sheet?.qualification;
  const waiting = available && (!fresh || behind) && sheet?.analyzing;
  // O clique manual pode antecipar a fila, mas não repetir uma execução em curso.
  const analyzing = !!(loading || sheet?.analysisRunning);
  const queued = sheet?.analyzing && !analyzing;
  function switchTab(next: boolean) {
    setHistory(next);
    const el = panel.current;
    if (el) {
      el.scrollTop = 0;
      if (el.parentElement) el.parentElement.scrollTop = 0;
    }
  }
  function locate(id: number) {
    setExpanded(false);
    show(id);
  }
  function useDraft(text: string) {
    if (!draft.trim()) {
      setExpanded(false);
      insert(text);
    }
  }
  async function run() {
    if (analyzing) return;
    setDone(undefined);
    setLoading(true);
    setError("");
    try {
      const update = await api<Snapshot>(path(id) + "/analysis", { reset: !!fresh });
      setReport(update);
      if (update.jev !== "unavailable" && update.openRouter !== "unavailable")
        setDone(update.through);
      setOpen(false);
      setExpandedHocus(true);
      setExpandedPocus(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <aside className={"insights" + (expanded ? " expanded" : "")} aria-label="Assistentes">
      <button
        className="toggle"
        type="button"
        aria-expanded={expanded}
        aria-controls="analysis"
        onClick={() => setExpanded(!expanded)}
      >
        <Sparkles size={17} />
        <strong>Hocus e Pocus</strong>
        <span>{analyzing ? "Analisando…" : queued ? "Na fila" : label || "Ficha"}</span>
        <ChevronDown size={17} />
      </button>
      <div className="insight-tabs" role="group" aria-label="Ver atendimento">
        <button aria-pressed={!history} onClick={() => switchTab(false)}>
          <FileText size={16} />
          Ficha
        </button>
        <button aria-pressed={history} onClick={() => switchTab(true)}>
          <History size={16} />
          Linha do tempo
        </button>
      </div>
      <div ref={panel} id="analysis" aria-busy={analyzing}>
        {history ? (
          <Timeline
            id={id}
            live={live}
            messages={items}
            show={locate}
            draft={draft}
            insert={useDraft}
          />
        ) : (
          <>
            {sheetError && <p role="alert">{sheetError}</p>}
            {example && (
              <div data-tour="gravacao" className="recorded">
                <span>Resposta gravada</span>
                {fresh?.evidenceId && (
                  <button
                    onClick={() => {
                      setExpandedHocus(true);
                      setOpen(true);
                      requestAnimationFrame(() =>
                        panel.current?.querySelector<HTMLButtonElement>(".evidence")?.focus(),
                      );
                    }}
                  >
                    <Play size={12} />
                    Ver resposta gravada
                  </button>
                )}
              </div>
            )}
            {queued && (
              <p className="loading" role="status">
                Análise agendada. Você pode antecipar.
              </p>
            )}
            {!queued && (waiting || loading) && (
              <div className="loading" role="status">
                <LoaderCircle size={15} className="motion-safe:animate-spin" />
                Classificando…
              </div>
            )}
            {!waiting && !loading && fresh && (fresh.scores || fresh.category) && (
              <Verdict
                key={"hocus-" + fresh.through}
                result={fresh}
                messages={items}
                show={locate}
                open={open}
                setOpen={setOpen}
                expanded={expandedHocus}
                setExpanded={setExpandedHocus}
              />
            )}
            {fresh?.jev === "unavailable" && <p>Classificação indisponível.</p>}
            {fresh?.openRouter === "unavailable" && <p>Não foi possível atualizar a ficha.</p>}
            {sheet && q?.applies ? (
              <Qualify
                q={q}
                expanded={expandedPocus}
                setExpanded={setExpandedPocus}
                show={locate}
                draft={draft}
                selected={selected}
                toggleQuestion={toggleQuestion}
                id={id}
                messages={items}
                revision={sheet.revision}
                refresh={live.refresh}
              />
            ) : (
              q && (
                <div className="not-applicable">
                  <ScanText size={16} />
                  Qualificação não se aplica
                </div>
              )
            )}
            {sheet && last && (
              <FilePanel id={id} open={locate} sheet={sheet} items={items} refresh={live.refresh} />
            )}
            {fresh?.brief && !behind && (
              <Disclosure
                className="plan"
                key={"plano-" + fresh.through}
                icon={ListChecks}
                title="Próximo passo sugerido"
              >
                <p>
                  {hasContent(fresh.brief.proximoPasso)
                    ? fresh.brief.proximoPasso
                    : "A análise não trouxe uma orientação. Confira a conversa ou tente reanalisar."}
                </p>
              </Disclosure>
            )}
            {behind && (
              <p role="status">
                {fresh?.recorded
                  ? "Última gravação preservada. A nova fala está fora do exemplo."
                  : "Há novas mensagens. A última ficha continua disponível."}
              </p>
            )}
            {sheet?.failure && <p role="alert">{sheet.failure}</p>}
            {error && <p role="alert">{error}</p>}
            {capError ? (
              <button className="action secondary" onClick={live.refresh}>
                Reconectar assistentes
              </button>
            ) : available || example ? (
              <>
                <button
                  data-tour="reanalisar"
                  className="recheck"
                  type="button"
                  disabled={!items.length}
                  aria-disabled={analyzing}
                  onClick={run}
                >
                  <RefreshCw size={16} className={analyzing ? "motion-safe:animate-spin" : ""} />
                  {analyzing ? "Analisando…" : fresh ? "Reanalisar do zero" : "Analisar conversa"}
                </button>
                <div className="run-result" role="status">
                  {!analyzing && done && done === fresh?.through && !behind && (
                    <>
                      <Check size={15} />
                      {example ? "Gravação reaplicada" : "Análise concluída"}
                    </>
                  )}
                </div>
              </>
            ) : cap ? (
              <p>
                Sem consulta externa. Para reproduzir uma análise gravada, use as falas do simulador
                sem editar.
              </p>
            ) : (
              <p>Consultando a configuração…</p>
            )}
          </>
        )}
      </div>
      {!history && fresh?.brief && !behind && (
        <div data-tour="rascunho" className="review">
          <Disclosure
            key={fresh.through}
            className="draft-preview"
            title="Rascunho sugerido"
            icon={PenLine}
          >
            {hasContent(fresh.brief.resposta) ? (
              <>
                <p>{fresh.brief.resposta}</p>
                <button
                  className="action"
                  disabled={!!draft.trim() || analyzing}
                  onClick={() => useDraft(fresh.brief!.resposta)}
                >
                  <MessageSquarePlus size={16} /> Usar rascunho
                </button>
                <div className="fine">
                  {draft.trim()
                    ? "Seu texto está preservado. Limpe o campo para usar o rascunho."
                    : "Revise antes de enviar."}
                </div>
              </>
            ) : (
              <p>A análise não trouxe uma resposta. Escreva no campo da conversa.</p>
            )}
          </Disclosure>
        </div>
      )}
    </aside>
  );
}
