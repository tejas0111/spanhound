/**
 * Live demo runner: executes Shelfmate against an OpenAI-compatible endpoint
 * in both modes, records the model conversation, and writes the Sentry span
 * spool for each run.
 *
 *   npx tsx scripts/run-patient.ts --task damaged-return
 *
 * Configure the endpoint with OPENAI_COMPAT_ENDPOINT, OPENAI_API_KEY and
 * OPENAI_MODEL (see .env.example). Without them it uses the key-free
 * Pollinations endpoint. Pass --out to record somewhere other than
 * fixtures/recorded, and --run-prefix to keep spool files separate.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { OpenAICompatibleModel } from "../src/agent/adapters/openaiCompatible.js";
import { RecordingModel } from "../src/agent/adapters/recorded.js";
import { resolveLiveModelConfig } from "../src/agent/liveConfig.js";
import { DEMO_TASKS } from "../src/patient/shelfmate.js";
import { runPatientScenario } from "../src/patient/run.js";
import { runDetectors } from "../src/detect/engine.js";
import { scoreRun } from "../src/detect/rank.js";

const { values } = parseArgs({
  options: {
    task: { type: "string", default: "damaged-return" },
    model: { type: "string", default: "openai" },
    out: { type: "string", default: "" },
    "run-prefix": { type: "string", default: "" },
  },
});

const task = DEMO_TASKS.find((t) => t.id === values.task);
if (!task) throw new Error(`unknown task ${values.task}; choose ${DEMO_TASKS.map((t) => t.id).join(", ")}`);

const spoolDir = join(process.cwd(), "spool");
const recordedDir = values.out ? values.out : join(process.cwd(), "fixtures", "recorded");
mkdirSync(spoolDir, { recursive: true });
mkdirSync(recordedDir, { recursive: true });

const config = resolveLiveModelConfig(process.env, values.model);
console.log(
  `endpoint: ${config.endpoint} · model: ${config.model} · provider: ${config.provider} · key: ${
    config.apiKey ? "set" : "none"
  }`,
);

for (const mode of ["buggy", "fixed"] as const) {
  const live = new OpenAICompatibleModel({
    endpoint: config.endpoint,
    label: config.label,
    ...(config.apiKey ? { apiKey: config.apiKey } : {}),
    retries: config.retries,
    retryDelayMs: config.retryDelayMs,
    timeoutMs: config.timeoutMs,
  });
  const recording = new RecordingModel(live, "Shelfmate", config.model, config.endpoint);
  console.log(`\n=== ${task.id} / ${mode} ===`);
  const output = await runPatientScenario({
    task,
    mode,
    model: recording,
    spoolDir,
    runId: `${values["run-prefix"]}${task.id}-${mode}`,
    modelName: config.model,
    provider: config.provider,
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
