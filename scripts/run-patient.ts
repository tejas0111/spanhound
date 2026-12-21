/**
 * Live demo runner: executes Shelfmate against the key-free Pollinations
 * endpoint in both modes, records the model conversation, and writes the
 * Sentry span spool for each run.
 *
 *   npx tsx scripts/run-patient.ts --task damaged-return
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { OpenAICompatibleModel } from "../src/agent/adapters/openaiCompatible.js";
import { RecordingModel } from "../src/agent/adapters/recorded.js";
import { DEMO_TASKS } from "../src/patient/shelfmate.js";
import { runPatientScenario } from "../src/patient/run.js";
import { runDetectors } from "../src/detect/engine.js";
import { scoreRun } from "../src/detect/rank.js";

const { values } = parseArgs({
  options: {
    task: { type: "string", default: "damaged-return" },
    model: { type: "string", default: "openai" },
  },
});

const task = DEMO_TASKS.find((t) => t.id === values.task);
if (!task) throw new Error(`unknown task ${values.task}; choose ${DEMO_TASKS.map((t) => t.id).join(", ")}`);

const spoolDir = join(process.cwd(), "spool");
const recordedDir = join(process.cwd(), "fixtures", "recorded");
mkdirSync(spoolDir, { recursive: true });
mkdirSync(recordedDir, { recursive: true });

for (const mode of ["buggy", "fixed"] as const) {
  const live = new OpenAICompatibleModel({
    endpoint: "https://text.pollinations.ai/openai",
    label: "pollinations",
    retries: 4,
    retryDelayMs: 10_000,
    timeoutMs: 120_000,
  });
  const recording = new RecordingModel(live, "Shelfmate", values.model, "https://text.pollinations.ai/openai");
  console.log(`\n=== ${task.id} / ${mode} ===`);
  const output = await runPatientScenario({
    task,
    mode,
    model: recording,
    spoolDir,
    runId: `${task.id}-${mode}`,
    modelName: values.model,
    provider: "pollinations",
    maxSteps: 7,
  });
  recording.save(join(recordedDir, `shelfmate-${task.id}-${mode}.json`));
  const { findings } = runDetectors(output.graph);
  const score = scoreRun(output.graph, findings);
  console.log("success:", output.success, "steps:", output.agent.steps.length, "status:", output.agent.status);
  console.log("tokens:", output.graph.usage.inputTokens, "in /", output.graph.usage.outputTokens, "out");
  console.log("spool:", output.spoolFile);
  console.log("findings:", findings.map((f) => `${f.detector}(${f.score.toFixed(0)})`).join(", ") || "none");
  console.log("waste share:", score.tokenWasteShare);
  console.log("final:", output.agent.finalText.slice(0, 300));
}
