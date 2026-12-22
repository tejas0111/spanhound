/**
 * Runs the demo patient with Sentry telemetry on.
 *
 *   SENTRY_DSN=https://... npm run sentry:demo
 *
 * With a DSN, the gen_ai spans go to your Sentry project: open Explore -> Agents, or
 * Dashboards -> AI Agents (Overview, Models, Tools), plus the AI Spans view and Conversations.
 * Without one, the exact same envelopes are written to spool/ so you can inspect them locally.
 */
import { join } from "node:path";
import { loadRecordedModel } from "../src/agent/adapters/recorded.js";
import { DEMO_TASKS } from "../src/patient/shelfmate.js";
import { runPatientScenario } from "../src/patient/run.js";

const task = DEMO_TASKS.find((t) => t.id === "damaged-return");
if (!task) throw new Error("demo task missing");

const dsn = process.env.SENTRY_DSN;
console.log(dsn ? "Sending spans to Sentry." : "No SENTRY_DSN: capturing spans to spool/.");

for (const mode of ["buggy", "fixed"] as const) {
  const model = loadRecordedModel(
    join(process.cwd(), "fixtures", "recorded", `shelfmate-damaged-return-${mode}.json`),
  );
  const output = await runPatientScenario({
    task,
    mode,
    model,
    spoolDir: join(process.cwd(), "spool"),
    runId: `sentry-demo-${mode}`,
    modelName: "authored-replay",
    provider: "spanhound",
  });
  console.log(
    `\n${mode}: ${output.graph.modelCalls.length} model calls, ${output.graph.toolCalls.length} tool calls, ` +
      `${output.graph.usage.inputTokens} input tokens, task ${output.success ? "passed" : "failed"}`,
  );
  if (output.spoolFile) console.log(`local spool: ${output.spoolFile}`);
}

console.log(
  "\nIn Sentry: Explore -> Agents (or Dashboards -> AI Agents), then open the trace and the AI Spans view.",
);
