/**
 * Builds the frozen demo traces from the recorded patient conversations.
 * Output: fixtures/traces/shelfmate-damaged-return-{buggy,fixed}.json
 */
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { loadRecordedModel } from "../src/agent/adapters/recorded.js";
import { runDetectors } from "../src/detect/engine.js";
import { scoreRun } from "../src/detect/rank.js";
import { DEMO_TASKS } from "../src/patient/shelfmate.js";
import { runPatientScenario } from "../src/patient/run.js";

const task = DEMO_TASKS.find((t) => t.id === "damaged-return");
if (!task) throw new Error("missing demo task");
const spoolDir = join(process.cwd(), "spool");
const traceDir = join(process.cwd(), "fixtures", "traces");
mkdirSync(spoolDir, { recursive: true });
mkdirSync(traceDir, { recursive: true });

for (const mode of ["buggy", "fixed"] as const) {
  const model = loadRecordedModel(
    join(process.cwd(), "fixtures", "recorded", `shelfmate-damaged-return-${mode}.json`),
  );
  const output = await runPatientScenario({
    task,
    mode,
    model,
    spoolDir,
    runId: `shelfmate-damaged-return-${mode}`,
    modelName: "authored-replay",
    provider: "spanhound",
  });
  if (!output.spoolFile) throw new Error("no spool file");
  copyFileSync(output.spoolFile, join(traceDir, `shelfmate-damaged-return-${mode}.json`));
  const { findings, failures } = runDetectors(output.graph);
  const score = scoreRun(output.graph, findings);
  console.log(`\n== ${mode} ==`);
  console.log("success:", output.success, "steps:", output.agent.steps.length);
  console.log(
    "tokens:",
    output.graph.usage.inputTokens,
    "in /",
    output.graph.usage.outputTokens,
    "out",
  );
  console.log(
    "findings:",
    findings.map((f) => `${f.detector}(${Math.round(f.score)})`).join(", ") || "none",
  );
  console.log("waste share:", score.tokenWasteShare, "failures:", failures.length);
  console.log("final:", output.agent.finalText);
}
