import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, MessageCircle, UserRound, Phone, Repeat2 } from "lucide-react";
import { identity, type Identity, type Receipt, type Message, type Contact } from "../shared/chat";
import { api, type Live, path, useData } from "./api";
import { Composer, Messages } from "./Chat";
import { phoneDisplay } from "./format";
import { Scenarios } from "./ScenarioPicker";
import { scenarios, type Scenario } from "./scenarios";

type Session = Identity & { contactId?: string; room?: string };
function saved(): Session | undefined {
  try {
    const info = JSON.parse(sessionStorage.getItem("moversa-client") ?? "null");
    const user = identity.parse({ name: info.name, phone: info.phone });
    if (!info.contactId || /^[a-f0-9-]{36}$/.test(info.contactId))
      return {
        ...user,
        contactId: info.contactId,
        ...(typeof info.room === "string" ? { room: info.room } : {}),
      };
  } catch {
    /* Uma aba nova começa sem identificação. */
  }
}
export function Simulator({ live }: { live: Live }) {
  const [savedClient, setClient] = useState(saved);
  const [tourStep, setTourStep] = useState("");
  const [tourClient, setTourClient] = useState<Session>();
  useEffect(() => {
    let cancelled = false;
    const prepare = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (!id.startsWith("sim-")) return;
      setTourStep(id);
      if (id === "sim-envio" || id === "sim-continuar")
        void api<Contact[]>("/contacts")
          .then((contacts) => {
            const demo = contacts.find((contact) => contact.phone === "+5519900000024");
            if (!cancelled && demo)
              setTourClient({ name: demo.name, phone: demo.phone, contactId: demo.id });
          })
          .catch(() => {});
    };
    const restore = () => setTourStep("");
    window.addEventListener("moversa-tour-prepare", prepare);
    window.addEventListener("moversa-tour-end", restore);
    return () => {
      cancelled = true;
      window.removeEventListener("moversa-tour-prepare", prepare);
      window.removeEventListener("moversa-tour-end", restore);
    };
  }, []);
  const client = tourStep
    ? tourStep === "sim-envio" || tourStep === "sim-continuar"
      ? tourClient
      : undefined
    : savedClient;
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [chosen, setChosen] = useState<Scenario>();
  const [reused, setReused] = useState("");
  const scenario =
    chosen ??
    scenarios.find((item) => client?.room === item.room) ??
    scenarios.find((item) => item.phone === (client ? phoneDisplay(client.phone) : phone));
  function choose(item: Scenario) {
    setChosen(item);
    setName(item.name);
    setPhone(item.phone);
    setReused("");
    setErrors([]);
    document.querySelector<HTMLButtonElement>(".identify .action")?.focus();
    // O telefone do cenário pode já ter conversa (o exemplo do guia, ou um teste anterior).
    // Nesse caso, sugere outro número fictício para a gravação começar do zero.
    void api<Contact[]>("/contacts")
      .then((contacts) => {
        const used = new Set(contacts.map((contact) => contact.phone));
        const normalized = (value: string) =>
          identity.parse({ name: item.name, phone: value }).phone;
        if (!used.has(normalized(item.phone))) return;
        for (let k = 1; k <= 9; k++) {
          const variant = "(19) 9000" + k + "-" + item.phone.slice(-4);
          if (!used.has(normalized(variant))) {
            setPhone(variant);
            setReused(item.phone);
            return;
          }
        }
      })
      .catch(() => {});
  }
  function identify(user?: Session) {
    if (user) sessionStorage.setItem("moversa-client", JSON.stringify(user));
    else sessionStorage.removeItem("moversa-client");
    setClient(user);
    setDraft("");
    setErrors([]);
    requestAnimationFrame(() => input.current?.focus());
  }
  return (
    <main className={"sim" + (client ? " talking" : "")}>
      {!client && (
        <Scenarios active={scenario} choose={choose} tourOpen={tourStep === "sim-cenarios"} />
      )}
      <div className="sim-column">
        <section className="device" aria-label="Simulador de WhatsApp">
          <div className="device-top">
            <span className="symbol">
              <MessageCircle size={23} />
            </span>
            <div className="min-w-0">
              <h1>{client ? "Atendimento" : "Simulador de WhatsApp"}</h1>
              <p className="truncate">
                {client
                  ? client.name + " · " + phoneDisplay(client.phone)
                  : "Cliente fictício · Conversa local"}
              </p>
            </div>
            {client && (
              <button
                aria-label="Trocar cliente"
                title="Trocar cliente"
                className="swap"
                onClick={() => {
                  setChosen(undefined);
                  setName("");
                  setPhone("");
                  identify();
                }}
              >
                <Repeat2 size={20} />
              </button>
            )}
          </div>
          {client ? (
            <>
              {client.contactId ? (
                <Conversation id={client.contactId} live={live} />
              ) : (
                <div className="start-chat">
                  <MessageCircle size={30} />
                  <h2>Comece a conversa</h2>
                  <p>Sua primeira mensagem vai abrir o atendimento no CRM.</p>
                  <button
                    className="example"
                    disabled={!!draft.trim()}
                    onClick={() => {
                      setDraft((scenario ?? scenarios[0]!).opening);
                      input.current?.focus();
                    }}
                  >
                    Usar um pedido de exemplo <ArrowRight size={16} />
                  </button>
                </div>
              )}
              {client.contactId && scenario && (
                <details
                  data-tour="sim-continuar"
                  className="follow-up"
                  open={tourStep === "sim-continuar" || undefined}
                >
                  <summary>Continuar cenário · {scenario.room}</summary>
                  <p>{scenario.check}</p>
                  <button
                    type="button"
                    className="example"
                    disabled={!!draft.trim()}
                    onClick={(e) => {
                      e.currentTarget.closest("details")?.removeAttribute("open");
                      setDraft(scenario.followUp);
                      input.current?.focus();
                    }}
                  >
                    Preparar segunda mensagem <ArrowRight size={16} />
                  </button>
                </details>
              )}
              <Composer
                simulator
                draft={draft}
                setDraft={setDraft}
                input={input}
                submit={async (text, requestId) => {
                  const { contactId, room, ...user } = client;
                  const item = await api<Receipt>("/simulator/messages", {
                    ...user,
                    text,
                    requestId,
                  });
                  if (contactId !== item.contactId || item.contactName !== user.name)
                    identify({
                      ...user,
                      name: item.contactName,
                      contactId: item.contactId,
                      ...(room ? { room } : {}),
                    });
                  live.refresh();
                  return item;
                }}
              />
            </>
          ) : (
            <form
              data-tour="sim-identificacao"
              className="identify"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                const check = identity.safeParse({ name, phone });
                if (check.success)
                  identify({ ...check.data, ...(chosen ? { room: chosen.room } : {}) });
                else {
                  const fields = check.error.issues.map((i) => String(i.path[0]));
                  setErrors(fields);
                  document.getElementById(fields[0]!)?.focus();
                }
              }}
            >
              <h2>Quem vai escrever?</h2>
              <p>
                Use dados fictícios. Sem chaves, envie as falas de um cenário sem editar. Com
                chaves, as mensagens do cliente são analisadas automaticamente.
              </p>
              <label htmlFor="name">
                <UserRound size={17} />
                Nome do cliente
              </label>
              <input
                id="name"
                autoComplete="off"
                maxLength={80}
                placeholder="Ex. Camila Silva"
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={errors.includes("name")}
                aria-describedby="name-error"
              />
              <span id="name-error" role="alert">
                {errors.includes("name") ? "Informe um nome com pelo menos dois caracteres." : ""}
              </span>
              <label htmlFor="phone">
                <Phone size={17} />
                Telefone com DDD
              </label>
              <input
                id="phone"
                type="tel"
                autoComplete="off"
                maxLength={26}
                placeholder="(19) 90000-0020"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                aria-invalid={errors.includes("phone")}
                aria-describedby="phone-error"
              />
              <span id="phone-error" role="alert">
                {errors.includes("phone") ? "Use um telefone brasileiro com DDD." : ""}
              </span>
              {reused && phone !== reused && (
                <p className="phone-note" role="status">
                  {reused} já tem uma conversa. Usamos outro número fictício para o cenário começar
                  do zero.
                </p>
              )}
              <button className="action">
                Abrir conversa <ArrowRight size={18} />
              </button>
            </form>
          )}
        </section>
        <a className="another" target="_blank" rel="noreferrer" href="/">
          Acompanhar no CRM em outra aba <ArrowUpRight size={17} />
        </a>
      </div>
    </main>
  );
}
function Conversation({ id, live }: { id: string; live: Live }) {
  const { data, error } = useData<Message[]>(path(id) + "/messages", live.revision);
  if (error)
    return (
      <div role="alert" className="notice flex-1">
        {error}{" "}
        <button onClick={live.refresh} className="underline">
          Atualizar
        </button>
      </div>
    );
  if (!data) return <div className="notice flex-1">Buscando conversa…</div>;
  return <Messages items={data} simulator />;
}
