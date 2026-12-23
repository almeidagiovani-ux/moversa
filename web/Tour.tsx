import { useEffect, useRef, useState } from "react";
import { Briefcase, ChevronDown, Code2 } from "lucide-react";
import { tour } from "../shared/tour";
import type { Contact } from "../shared/chat";
import "./tour.css";

type Lens = "negocio" | "tecnologia";
type Position = { lens: Lens; index: number };
function visibleRect(element: HTMLElement) {
  const rect = element.getBoundingClientRect();
  let left = Math.max(0, rect.left),
    top = Math.max(0, rect.top);
  let right = Math.min(innerWidth, rect.right),
    bottom = Math.min(innerHeight, rect.bottom);
  for (
    let parent = element.parentElement;
    parent && parent !== document.body;
    parent = parent.parentElement
  ) {
    const style = getComputedStyle(parent);
    if (/(auto|scroll|hidden|clip)/.test(style.overflowX + " " + style.overflowY)) {
      const bounds = parent.getBoundingClientRect();
      left = Math.max(left, bounds.left);
      right = Math.min(right, bounds.right);
      top = Math.max(top, bounds.top);
      bottom = Math.min(bottom, bounds.bottom);
    }
  }
  if (innerWidth <= 720) bottom = Math.min(bottom, innerHeight * 0.54);
  return new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
}

export function Tour({
  active,
  setActive,
}: {
  active: boolean;
  setActive: (active: boolean) => void;
}) {
  const [choice, setChoice] = useState(() => !localStorage.getItem("moversa-tour") && !active);
  const [position, setPosition] = useState<Position>(() => {
    try {
      const query = new URLSearchParams(location.search);
      const lens = query.get("guia");
      if (lens === "negocio" || lens === "tecnologia") {
        const requested = Number(query.get("passo") || 1);
        return {
          lens,
          index: Number.isInteger(requested)
            ? Math.max(0, Math.min(tour.length - 1, requested - 1))
            : 0,
        };
      }
      const saved = JSON.parse(
        sessionStorage.getItem("moversa-tour-position") || '{"lens":"negocio","index":0}',
      );
      if (
        (saved.lens === "negocio" || saved.lens === "tecnologia") &&
        Number.isInteger(saved.index) &&
        saved.index >= 0 &&
        saved.index < tour.length
      )
        return saved as Position;
      return { lens: "negocio", index: 0 };
    } catch {
      return { lens: "negocio", index: 0 };
    }
  });
  const [anchor, setAnchor] = useState<{ id: string; rect: DOMRect } | null>(null);
  const [missing, setMissing] = useState(false);
  const [chapters, setChapters] = useState(false);
  const [more, setMore] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const step = tour[position.index]!;
  const save = (next: Position) => {
    sessionStorage.setItem("moversa-tour-position", JSON.stringify(next));
    setPosition(next);
  };
  function start(lens: Lens) {
    window.dispatchEvent(new Event("moversa-tour-start"));
    localStorage.setItem("moversa-tour", lens);
    sessionStorage.setItem("moversa-tour-active", "1");
    save({ lens, index: 0 });
    setChoice(false);
    setActive(true);
  }
  function exit() {
    window.dispatchEvent(new Event("moversa-tour-end"));
    sessionStorage.removeItem("moversa-tour-active");
    sessionStorage.removeItem("moversa-tour-position");
    if (location.pathname !== "/simulador") sessionStorage.removeItem("moversa-tour-drafts");
    localStorage.setItem("moversa-tour", position.lens);
    setActive(false);
    setChoice(false);
    const url = new URL(location.href);
    url.searchParams.delete("guia");
    url.searchParams.delete("passo");
    history.replaceState(null, "", url);
  }
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    if (active) sessionStorage.setItem("moversa-tour-active", "1");
    if (!active && (query.get("guia") === "negocio" || query.get("guia") === "tecnologia")) {
      sessionStorage.setItem("moversa-tour-active", "1");
      setChoice(false);
      setActive(true);
    }
    const open = () => setChoice(true);
    window.addEventListener("moversa-tour-open", open);
    return () => window.removeEventListener("moversa-tour-open", open);
  }, []);
  useEffect(() => {
    if (!active) return;
    sessionStorage.setItem("moversa-tour-position", JSON.stringify(position));
    setAnchor(null);
    setMissing(false);
    setMore(false);
    let cancelled = false;
    let timer = 0;
    const setup = async () => {
      let target = step.rota === "simulador" ? "/simulador" : "/";
      if (step.rota === "atendimento") {
        try {
          const result = await fetch("/api/contacts");
          const contacts: Contact[] = await result.json();
          const demo = contacts.find((contact) => contact.phone === "+5519900000024");
          target += demo ? "#atendimento/" + demo.id : "#atendimento";
        } catch {
          target += "#atendimento";
        }
      } else if (step.rota === "fila") target += "#atendimento";
      else if (step.rota === "negocios") target += "#negocios";
      if (cancelled) return;
      const [pathname, hash] = target.split("#");
      if (location.pathname !== pathname && step.rota !== "central") {
        location.assign(target);
        return;
      }
      if (hash && location.hash !== "#" + hash) location.hash = hash;
      if (!step.alvo) {
        title.current?.focus();
        return;
      }
      let attempts = 0;
      window.dispatchEvent(new CustomEvent("moversa-tour-prepare", { detail: step.id }));
      const update = () => {
        if (cancelled) return;
        const element = document.querySelector<HTMLElement>('[data-tour~="' + step.alvo + '"]');
        if (element && element.getClientRects().length) {
          element.scrollIntoView({
            block: innerWidth <= 720 ? "start" : "center",
            inline: "nearest",
            behavior: "instant",
          });
          const rect = visibleRect(element);
          if (rect.width > 0 && rect.height > 0) {
            setAnchor({ id: step.id, rect });
            title.current?.focus();
            return;
          }
        }
        if (++attempts < 20) {
          if (attempts % 3 === 0)
            window.dispatchEvent(new CustomEvent("moversa-tour-prepare", { detail: step.id }));
          timer = window.setTimeout(update, 100);
        } else {
          setMissing(true);
          title.current?.focus();
        }
      };
      timer = window.setTimeout(update, 150);
    };
    void setup();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.dispatchEvent(new Event("moversa-tour-end"));
    };
  }, [active, position.index]);
  useEffect(() => {
    if (!active) return;
    const update = () => {
      const element =
        step.alvo && document.querySelector<HTMLElement>('[data-tour~="' + step.alvo + '"]');
      if (element && element.getClientRects().length) {
        const rect = visibleRect(element);
        if (rect.width > 0 && rect.height > 0) setAnchor({ id: step.id, rect });
      }
    };
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    const observer = new ResizeObserver(update);
    observer.observe(document.body);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      observer.disconnect();
    };
  }, [active, step]);
  useEffect(() => {
    if (!active && !choice) return;
    if (choice) title.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (active) exit();
        else {
          localStorage.setItem("moversa-tour", "explorar");
          setChoice(false);
        }
      } else if (!choice && event.key === "ArrowRight" && position.index < tour.length - 1)
        save({ ...position, index: position.index + 1 });
      else if (!choice && event.key === "ArrowLeft" && position.index > 0)
        save({ ...position, index: position.index - 1 });
      else if (!choice && event.key.toLowerCase() === "t" && !event.ctrlKey && !event.metaKey)
        save({ ...position, lens: position.lens === "negocio" ? "tecnologia" : "negocio" });
      else if (event.key === "Tab" && dialog.current) {
        const buttons = [...dialog.current.querySelectorAll<HTMLElement>("button:not([disabled])")];
        if (!buttons.length) return;
        if (
          event.shiftKey &&
          (document.activeElement === buttons[0] || document.activeElement === title.current)
        ) {
          event.preventDefault();
          buttons.at(-1)?.focus();
        }
        if (!event.shiftKey && document.activeElement === buttons.at(-1)) {
          event.preventDefault();
          buttons[0]?.focus();
        }
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [active, choice, position]);
  const content = step[position.lens];
  const currentAnchor = anchor?.id === step.id ? anchor.rect : null;
  let panelPosition: React.CSSProperties | undefined;
  if (currentAnchor && innerWidth > 720) {
    const width = Math.min(480, innerWidth - 32);
    const height = dialog.current?.offsetHeight ?? 320;
    const right = currentAnchor.right + 16;
    const left = currentAnchor.left - width - 16;
    if (right + width <= innerWidth - 8)
      panelPosition = {
        left: right,
        right: "auto",
        top: Math.max(8, Math.min(currentAnchor.top, innerHeight - height - 8)),
        bottom: "auto",
      };
    else if (left >= 8)
      panelPosition = {
        left,
        right: "auto",
        top: Math.max(8, Math.min(currentAnchor.top, innerHeight - height - 8)),
        bottom: "auto",
      };
    else if (currentAnchor.bottom + height + 16 <= innerHeight)
      panelPosition = {
        left: Math.max(8, Math.min(currentAnchor.left, innerWidth - width - 8)),
        right: "auto",
        top: currentAnchor.bottom + 16,
        bottom: "auto",
      };
    else if (currentAnchor.top >= height + 16)
      panelPosition = {
        left: Math.max(8, Math.min(currentAnchor.left, innerWidth - width - 8)),
        right: "auto",
        top: currentAnchor.top - height - 16,
        bottom: "auto",
      };
  }
  if (!active && !choice) return null;
  return (
    <div className="tour-overlay">
      {active && currentAnchor && (
        <div
          className="tour-spot"
          data-step={step.id}
          style={{
            top: currentAnchor.top,
            left: currentAnchor.left,
            width: currentAnchor.width,
            height: currentAnchor.height,
          }}
        />
      )}
      <div
        className={"tour-dialog" + (active && currentAnchor ? " anchored" : "")}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        style={panelPosition}
        ref={dialog}
      >
        {choice ? (
          <>
            <span className="tour-kicker">BEM-VINDO AO MOVERSA</span>
            <h2 id="tour-title" tabIndex={-1} ref={title}>
              Conheça o Moversa
            </h2>
            <p>
              Um CRM de móveis planejados com conversas simuladas. A IA sugere, e a equipe decide.
            </p>
            <div className="tour-choices">
              <button className="tour-choice" onClick={() => start("negocio")}>
                <Briefcase size={20} aria-hidden="true" />
                <span>
                  <strong>Visão de negócio</strong>
                  <small>O problema da loja e como a equipe usa cada tela.</small>
                </span>
              </button>
              <button className="tour-choice" onClick={() => start("tecnologia")}>
                <Code2 size={20} aria-hidden="true" />
                <span>
                  <strong>Visão de tecnologia</strong>
                  <small>Arquitetura, decisões e o arquivo de cada uma.</small>
                </span>
              </button>
            </div>
            <p className="tour-hint">
              Cerca de 10 minutos. Dá para trocar de visão a qualquer momento.
            </p>
            <button
              className="tour-link"
              onClick={() => {
                localStorage.setItem("moversa-tour", "explorar");
                setChoice(false);
                setActive(false);
              }}
            >
              Explorar sem guia
            </button>
          </>
        ) : (
          <>
            <div className="tour-head">
              <span className="tour-kicker" aria-live="polite">
                {step.capitulo} · Passo {position.index + 1} de {tour.length}
              </span>
              <div className="tour-lens" role="group" aria-label="Visão do guia">
                <button
                  aria-pressed={position.lens === "negocio"}
                  onClick={() => save({ ...position, lens: "negocio" })}
                >
                  Negócio
                </button>
                <button
                  aria-pressed={position.lens === "tecnologia"}
                  onClick={() => save({ ...position, lens: "tecnologia" })}
                >
                  Tecnologia
                </button>
              </div>
            </div>
            <div className="tour-progress" aria-hidden="true">
              <span style={{ width: ((position.index + 1) / tour.length) * 100 + "%" }} />
            </div>
            <h2 id="tour-title" tabIndex={-1} ref={title}>
              {step.titulo}
            </h2>
            {missing && <p className="tour-missing">Este passo precisa dos exemplos iniciais.</p>}
            <p>{content.texto}</p>
            {step.id === "visao-geral" && position.lens === "tecnologia" && (
              <svg
                className="tour-diagram"
                viewBox="0 0 400 145"
                role="img"
                aria-label="Simulador e assistentes conectados à API, que usa o banco e atualiza as telas via Socket.IO"
              >
                <rect x="4" y="10" width="88" height="38" rx="8" />
                <rect x="125" y="10" width="95" height="38" rx="8" />
                <rect x="275" y="10" width="120" height="38" rx="8" />
                <rect x="125" y="95" width="95" height="38" rx="8" />
                <rect x="275" y="95" width="120" height="38" rx="8" />
                <path d="M92 29h33 M220 29h55 M172 48v47 M220 114h55 M48 86h124" />
                <text x="48" y="34" textAnchor="middle">
                  Simulador
                </text>
                <text x="172" y="34" textAnchor="middle">
                  API Fastify
                </text>
                <text x="335" y="34" textAnchor="middle">
                  PostgreSQL
                </text>
                <text x="172" y="119" textAnchor="middle">
                  Socket.IO
                </text>
                <text x="335" y="119" textAnchor="middle">
                  Telas
                </text>
                <text x="48" y="105" textAnchor="middle">
                  Hocus · Pocus
                </text>
              </svg>
            )}
            {content.mais && (
              <>
                <button className="tour-link" onClick={() => setMore(!more)} aria-expanded={more}>
                  Saiba mais
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
                {more && <p className="tour-more">{content.mais}</p>}
              </>
            )}
            {position.lens === "tecnologia" && (
              <p className="tour-files">Onde está: {step.tecnologia.arquivos.join(" · ")}</p>
            )}
            {chapters && (
              <div className="tour-chapters">
                {[...new Set(tour.map((s) => s.capitulo))].map((name) => (
                  <button
                    key={name}
                    aria-current={name === step.capitulo ? "step" : undefined}
                    onClick={() => {
                      save({ ...position, index: tour.findIndex((s) => s.capitulo === name) });
                      setChapters(false);
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
            <div className="tour-nav">
              <button
                className="tour-link"
                onClick={() => setChapters(!chapters)}
                aria-expanded={chapters}
              >
                Capítulos
              </button>
              <button className="tour-link" onClick={exit}>
                {position.index === tour.length - 1 ? "Explorar o app" : "Sair"}
              </button>
              <span className="tour-spacer" />
              <button
                className="tour-secondary"
                disabled={!position.index}
                onClick={() => save({ ...position, index: position.index - 1 })}
              >
                Voltar
              </button>
              {position.index < tour.length - 1 ? (
                <button
                  className="tour-primary"
                  onClick={() => save({ ...position, index: position.index + 1 })}
                >
                  Próximo
                </button>
              ) : (
                <button
                  className="tour-primary"
                  onClick={() =>
                    save({ lens: position.lens === "negocio" ? "tecnologia" : "negocio", index: 0 })
                  }
                >
                  Recomeçar pela outra lente
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
