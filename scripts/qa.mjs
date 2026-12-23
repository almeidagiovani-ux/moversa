// Uma rodada por execução. Preserva o histórico sem gravar payloads ou saídas do provedor.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const now = new Date().toISOString();
const real = process.argv.includes("--ai");
const report = [
  "# Moversa · Rodada de verificação",
  "",
  "Início em " + now,
  "",
  "Ambiente " + process.platform + " · " + process.arch + " · Node " + process.version,
  "",
  real
    ? "Ensaio externo com 14 entradas sintéticas. Há possibilidade de cobrança."
    : "Bateria local, sem consultas de IA.",
  "",
  real ? "Comando · `npm run qa:ai`" : "Comando · `npm run qa`",
  "",
];
const hashes = createHash("sha256");
for (const path of ["server", "shared", "scripts", "tests", "web", "drizzle", "docker"]) {
  for (const entry of readdirSync(path, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name))
    .sort()) {
    hashes.update(entry.replaceAll("\\", "/")).update(readFileSync(entry));
  }
}
for (const file of [
  "compose.yaml",
  "Dockerfile",
  ".dockerignore",
  "package.json",
  "package-lock.json",
  "vite.config.ts",
  "vitest.config.ts",
  "playwright.config.ts",
  "tsconfig.json",
  ".prettierignore",
  ".prettierrc",
])
  hashes.update(readFileSync(file));
report.push(
  "SHA-256 dos fontes, testes e configuração selecionados",
  "",
  "`" + hashes.digest("hex") + "`",
  "",
);
const output = "docs/rodadas/" + now.replaceAll(":", "-") + (real ? "-ia" : "-local") + ".md";
mkdirSync("docs/rodadas", { recursive: true });
function run(name, cmd, args, kind) {
  const start = performance.now();
  console.log(name);
  const r = spawnSync(process.execPath, [cmd, ...args], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, NO_COLOR: "1" },
  });
  const seconds = ((performance.now() - start) / 1000).toFixed(1);
  let ok = r.status === 0;
  const details = [];
  try {
    if (kind === "vitest") {
      const data = JSON.parse(r.stdout);
      const tests = data.testResults.flatMap((s) => s.assertionResults);
      ok = ok && tests.length > 0 && tests.every((t) => t.status === "passed");
      for (const t of tests)
        details.push("- " + (t.status === "passed" ? "OK" : "Revisar") + " · " + t.fullName);
    }
    if (kind === "playwright") {
      const data = JSON.parse(r.stdout);
      const walk = (s) => [...s.specs, ...(s.suites ?? []).flatMap(walk)];
      const specs = data.suites.flatMap(walk);
      ok =
        ok &&
        data.errors.length === 0 &&
        specs.length > 0 &&
        specs.length === data.stats.expected &&
        specs.every((s) => s.ok && s.tests.every((t) => t.status === "expected"));
      for (const s of specs)
        details.push(
          "- " +
            (s.ok && s.tests.every((t) => t.status === "expected") ? "OK" : "Revisar") +
            " · " +
            s.title,
        );
    }
    if (kind === "ai") {
      const rows = r.stdout
        .split(/\r?\n/)
        .filter((s) =>
          /^(Cozinha|Quarto|Escritório|Banheiro|Lavanderia|Varanda) (original|variante) [12] [a-z_]+ [a-z]+ [a-z]+ modelo=(ok|revisar) ficha=(ok|revisar) (OK|Revisar)$/.test(
            s,
          ),
        );
      ok = ok && rows.length === 14 && rows.every((row) => row.endsWith(" OK"));
      details.push(...rows.map((row) => "- " + row));
    }
  } catch {
    ok = false;
    details.push("Não foi possível interpretar o resultado estruturado.");
  }
  report.push(
    "## " + name,
    "",
    (ok ? "Passou" : "Falhou") + " em " + seconds + " s",
    "",
    ...details,
    "",
  );
  console.log(ok ? "OK" : "Falhou", seconds + "s");
  if (!ok) {
    process.exitCode = 1;
    if (!real)
      console.error((r.stderr || r.stdout || "Confira as dependências locais.").slice(-800));
  }
  return ok;
}
if (real) {
  report.push(
    "Ordem dos campos de cada caso",
    "",
    "Ambiente · redação · falas · classe · Hocus · Pocus · modelo e orçamento bruto · valor na ficha · resultado.",
    "",
  );
  run("Hocus e Pocus", "--import", ["tsx", "scripts/check-scenarios.ts"], "ai");
} else {
  run("Formatação", "node_modules/prettier/bin/prettier.cjs", [
    "--check",
    "server",
    "shared",
    "web",
    "tests",
    "scripts",
    "*.config.ts",
  ]);
  const types = run("TypeScript", "node_modules/typescript/bin/tsc", ["--noEmit"]);
  const build = types && run("Build Vite", "node_modules/vite/bin/vite.js", ["build"]);
  for (const [title, group] of [
    ["Regras e IA simulada", "unit"],
    ["HTTP e PostgreSQL", "database"],
  ]) {
    run(
      title,
      "node_modules/vitest/vitest.mjs",
      ["run", "tests/" + group, "--reporter=json"],
      "vitest",
    );
  }
  if (build)
    run(
      "Navegador",
      "node_modules/@playwright/test/cli.js",
      ["test", "--reporter=json"],
      "playwright",
    );
  else report.push("Navegador não executado porque o build não passou.");
}
report.push(
  "**Conclusão da rodada** · " +
    (process.exitCode ? "Revisar pendências" : "Passou nos critérios automatizados"),
  "",
);
writeFileSync(output, report.join("\n"), { flag: "wx" });
console.log(output);
