/**
 * Builds the frozen demo traces from the recorded patient conversations.
 * Existing traces are kept: span IDs are cited by the investigator fixture and
 * the write-up, so regeneration must be explicit.
 *
 *   npx tsx scripts/build-demo-fixtures.ts           # only missing traces
 *   npx tsx scripts/build-demo-fixtures.ts --force   # regenerate everything
 */
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { loadRecordedModel } from "../src/agent/adapters/recorded.js";
import { runDetectors } from "../src/detect/engine.js";
import { scoreRun } from "../src/detect/rank.js";
import { DEMO_TASKS } from "../src/patient/shelfmate.js";
import { runPatientScenario } from "../src/patient/run.js";

const { values } = parseArgs({
  options: {
    force: { type: "boolean", default: false },
    task: { type: "string", default: "" },
  },
});
const spoolDir = join(process.cwd(), "spool");
const traceDir = join(process.cwd(), "fixtures", "traces");
mkdirSync(spoolDir, { recursive: true });
mkdirSync(traceDir, { recursive: true });

for (const task of DEMO_TASKS.filter((t) => !values.task || t.id === values.task)) {
  for (const mode of ["buggy", "fixed"] as const) {
    const file = join(traceDir, `shelfmate-${task.id}-${mode}.json`);
    if (existsSync(file) && !values.force) {
      console.log(`skip ${task.id}/${mode} (exists; --force to regenerate)`);
      continue;
    }
    const model = loadRecordedModel(
      join(process.cwd(), "fixtures", "recorded", `shelfmate-${task.id}-${mode}.json`),
    );
    const output = await runPatientScenario({
      task,
      mode,
      model,
      spoolDir,
      runId: `shelfmate-${task.id}-${mode}`,
      modelName: "authored-replay",
      provider: "spanhound",
    });
    if (!output.spoolFile) throw new Error("no spool file");
    copyFileSync(output.spoolFile, file);
    const { findings, failures } = runDetectors(output.graph);
    const score = scoreRun(output.graph, findings);
    console.log(`\n== ${task.id} / ${mode} ==`);
    console.log("success:", output.success, "steps:", output.agent.steps.length);
    console.log("tokens:", output.graph.usage.inputTokens, "in /", output.graph.usage.outputTokens, "out");
    console.log(
      "findings:",
      findings.map((f) => `${f.detector}(${Math.round(f.score)})`).join(", ") || "none",
    );
    console.log("waste share:", score.tokenWasteShare, "failures:", failures.length);
    console.log("final:", output.agent.finalText);
  }
}
