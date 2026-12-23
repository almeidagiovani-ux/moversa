import { createRoot } from "react-dom/client";
import { useState, useEffect } from "react";
import { Columns3, MessagesSquare, Smartphone, Compass } from "lucide-react";
import { useLive } from "./api";
import { Crm } from "./Crm";
import { Simulator } from "./Simulator";
import { Tour } from "./Tour";
import "./style.css";
import "./business.css";
import "./insights.css";

function Moversa() {
  const live = useLive();
  const simulator = location.pathname === "/simulador";
  const [route, setRoute] = useState(location.hash);
  const [tourActive, setTourActive] = useState(() => {
    const lens = new URLSearchParams(location.search).get("guia");
    return (
      sessionStorage.getItem("moversa-tour-active") === "1" ||
      lens === "negocio" ||
      lens === "tecnologia"
    );
  });
  useEffect(() => {
    const routeChanged = () => setRoute(location.hash);
    window.addEventListener("hashchange", routeChanged);
    return () => window.removeEventListener("hashchange", routeChanged);
  }, []);
  const board = !simulator && route.split("/")[0] === "#negocios";
  document.title = "Moversa · " + (simulator ? "Simulador" : board ? "Negócios" : "Atendimento");
  return (
    <div className={"app" + (tourActive ? " with-tour" : "")}>
      <header>
        <a aria-label="Moversa" className="brand" href="/">
          <img width="36" height="36" alt="" src="/moversa.svg" />
          Moversa
        </a>
        <nav className="nav" aria-label="Ambiente">
          <a href="/#atendimento" aria-current={!simulator && !board ? "page" : undefined}>
            <MessagesSquare size={18} />
            Atendimento
          </a>
          <a href="/#negocios" aria-current={board ? "page" : undefined}>
            <Columns3 size={18} />
            Negócios
          </a>
        </nav>
        <div className="team">
          <span role="status">
            <i className={live.connected ? "" : "off"} />
            {live.connected ? "Conectado" : "Reconectando"}
          </span>
        </div>
        <a className="client-link" href="/simulador" aria-current={simulator ? "page" : undefined}>
          <Smartphone size={17} />
          Simulador
        </a>
        <button
          className="client-link"
          onClick={() => window.dispatchEvent(new Event("moversa-tour-open"))}
        >
          <Compass size={17} /> Guia
        </button>
      </header>
      {simulator ? (
        <Simulator live={live} />
      ) : (
        <Crm live={live} route={route} tourActive={tourActive} />
      )}
      <Tour active={tourActive} setActive={setTourActive} />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Moversa />);

// A abertura fica 3 s à vista, contados de quando apareceu (ou até o app montar, se demorar mais).
const splash = document.getElementById("splash");
if (splash) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    ? 0
    : 3200 - (performance.now() - ((window as { moversaSplashAt?: number }).moversaSplashAt ?? 0));
  setTimeout(
    () => {
      splash.classList.add("done");
      setTimeout(() => splash.remove(), 650);
    },
    Math.max(0, still),
  );
}
