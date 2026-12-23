import type { ReactNode } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";

export function ModuleToggle({
  name,
  icon: Icon,
  expanded,
  onToggle,
  summary,
}: {
  name: "Hocus" | "Pocus";
  icon: LucideIcon;
  expanded: boolean;
  onToggle: () => void;
  summary?: string;
}) {
  return (
    <button
      type="button"
      data-tour={name === "Hocus" ? "hocus-conceito" : "pocus-conceito"}
      className="module"
      aria-expanded={expanded}
      aria-controls={"body-" + name}
      onClick={onToggle}
    >
      <Icon size={18} />
      <strong>{name}</strong>
      {!expanded && summary && <span className="module-summary">{summary}</span>}
      <small>
        Sistema {name === "Hocus" ? 1 : 2}
        <span className="module-role"> · {name === "Hocus" ? "classifica" : "sugere"}</span>
      </small>
      <ChevronDown size={17} />
    </button>
  );
}

export function Disclosure({
  className,
  icon: Icon,
  title,
  children,
}: {
  className: string;
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <details
      data-tour={className === "plan" ? "proximo-passo" : undefined}
      className={"disclosure " + className}
      onToggle={(e) => {
        const box = e.currentTarget;
        if (box.open) box.scrollIntoView({ block: "nearest" });
      }}
    >
      <summary>
        <Icon size={17} />
        {title}
        <ChevronDown size={17} />
      </summary>
      <div className="disclosure-body">{children}</div>
    </details>
  );
}

export function hasContent(text: string) {
  return /[\p{L}\p{N}]/u.test(text);
}
