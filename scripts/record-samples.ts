import { readFile, writeFile, rename } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scenarios } from "../web/scenarios.ts";
import { settings } from "../server/config.ts";
import { accumulate } from "../server/ai/update.ts";

if (!settings.TYPESAFE_API_KEY || !settings.OPENROUTER_API_KEY)
  throw new Error("As duas chaves dos provedores são necessárias para regravar.");

const path = "shared/samples.json";
const original = JSON.parse(await readFile(path, "utf8")) as Array<{ inputs: string[] }>;
const expected = scenarios.flatMap((scenario) => [
  [scenario.opening],
  [scenario.opening, scenario.followUp],
]);
if (JSON.stringify(original.map((sample) => sample.inputs)) !== JSON.stringify(expected))
  throw new Error(
    "As falas existentes não coincidem com os cenários; nenhuma gravação foi alterada.",
  );

const recordings = [];
for (const scenario of scenarios) {
  for (const count of [1, 2]) {
    const inputs = [scenario.opening, scenario.followUp].slice(0, count);
    const messages = inputs.map((text, index) => ({ id: index + 1, text }));
    const { report, changes } = await accumulate(messages, 0, [], settings);
    const item = {
      inputs,
      recordedAt: new Date().toISOString(),
      hocus: settings.TYPESAFE_MODEL,
      pocus: settings.OPENROUTER_MODEL,
      report,
      changes,
    };
    recordings.push(item);
    console.log(
      JSON.stringify({
        scenario: scenario.room,
        count,
        jev: report.jev,
        category: report.category,
        openRouter: report.openRouter,
        scores: report.scores,
      }),
    );
    if (report.jev === "unavailable" || report.openRouter !== "ok") {
      await writeFile(
        join(tmpdir(), "moversa-gravacoes-parciais.json"),
        JSON.stringify(recordings, null, 2),
      );
      throw new Error("Um provedor ficou indisponível; o arquivo de gravações não foi alterado.");
    }
    if (
      (report.jev !== "ok" || !report.category) &&
      !(scenario.room === "Varanda" && count === 1)
    ) {
      await writeFile(
        join(tmpdir(), "moversa-gravacoes-parciais.json"),
        JSON.stringify(recordings, null, 2),
      );
      throw new Error(
        `Revisar inesperado: ${scenario.room}, fala ${count}. Arquivo original preservado.`,
      );
    }
  }
}
const temporary = "shared/samples.json.pending";
await writeFile(temporary, JSON.stringify(recordings, null, 2) + "\n", { flag: "wx" });
await rename(temporary, path);
console.log("As 12 gravações foram atualizadas.");
