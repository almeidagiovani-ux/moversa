import {
  ArrowRight,
  ChevronDown,
  Layers,
  Check,
  CookingPot,
  BedDouble,
  Monitor,
  Bath,
  WashingMachine,
  Armchair,
} from "lucide-react";
import { useState } from "react";
import { scenarios, type Scenario } from "./scenarios";
const icons = [CookingPot, BedDouble, Monitor, Bath, WashingMachine, Armchair];
export function Scenarios({
  active,
  choose,
  tourOpen = false,
}: {
  active?: Scenario;
  choose: (item: Scenario) => void;
  tourOpen?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <aside
      data-tour="sim-cenarios"
      className={
        "scenarios max-w-[450px] min-[851px]:min-w-[330px]" +
        (expanded || tourOpen ? " browse" : "")
      }
      aria-label="Cenários de teste"
    >
      <button
        className="scenario-toggle"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded || tourOpen}
        aria-controls="scenarios"
      >
        <Layers size={17} />
        {active ? active.room + " · " + active.title : "Explorar seis cenários"}
        <ChevronDown size={17} />
      </button>
      <div id="scenarios">
        <div className="sim-title flex items-center gap-2 text-sm font-bold text-primary">
          <Layers size={19} />
          Laboratório de atendimento
        </div>
        <h2>Escolha um cenário</h2>
        <p>Escolha um exemplo ou preencha os dados de um cliente fictício.</p>
        <div className="rooms mt-4 mb-3 grid gap-2">
          {scenarios.map((s, i) => {
            const Icon = icons[i]!;
            return (
              <button
                key={s.room}
                className="group flex min-h-14 items-center gap-3 rounded-2xl border border-line bg-white px-3.5 py-2 text-left hover:border-primary/50 hover:bg-tint/50 aria-pressed:border-primary aria-pressed:bg-tint"
                aria-pressed={active === s}
                onClick={() => {
                  choose(s);
                  setExpanded(false);
                }}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-soft text-primary group-aria-pressed:bg-primary group-aria-pressed:text-white">
                  <Icon size={19} />
                </span>
                <span className="flex flex-1 flex-col gap-0.5">
                  <strong className="font-display text-sm">{s.room}</strong>
                  <span className="text-[13px] text-muted">{s.title}</span>
                </span>
                {active === s ? (
                  <Check size={17} className="text-primary" />
                ) : (
                  <ArrowRight
                    size={16}
                    className="text-primary motion-safe:transition-transform group-hover:translate-x-0.5"
                  />
                )}
              </button>
            );
          })}
        </div>
        {active && (
          <div className="border-l-[3px] border-accent pl-3 text-sm">
            <strong>O que observar</strong>
            <p>{active.check}</p>
          </div>
        )}
      </div>
    </aside>
  );
}
