/**
 * Runs the investigator over the frozen Shelfmate trace, captures its own Sentry spans,
 * and audits the investigator with its own detectors.
 *
 *   npx tsx scripts/run-investigator.ts --variant broken
 *   npx tsx scripts/run-investigator.ts --variant fixed
 */
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { loadRecordedModel } from "../src/agent/adapters/recorded.js";
import { runInvestigator } from "../src/agent/investigator.js";
import { loadTraceGraph } from "../src/analysis/demo.js";
import { runDetectors } from "../src/detect/engine.js";
import { scoreRun } from "../src/detect/rank.js";
import { initTelemetry } from "../src/telemetry/sentry.js";
import { buildRunGraph } from "../src/trace/runGraph.js";
import { parseTrace } from "../src/trace/parse.js";

const { values } = parseArgs({
  options: {
    variant: { type: "string", default: "broken" },
    out: { type: "string", default: "" },
  },
});

const variant = values.variant === "fixed" ? "fixed" : "broken";
const runId = `spanhound-investigation-${variant}`;
const spoolDir = join(process.cwd(), "spool");
const traceDir = join(process.cwd(), "fixtures", "traces");
mkdirSync(spoolDir, { recursive: true });
mkdirSync(traceDir, { recursive: true });

const patient = loadTraceGraph(join(traceDir, "shelfmate-damaged-return-buggy.json"), {
  id: "shelfmate-damaged-return-buggy",
  patient: "Shelfmate",
  task: "Hi, my order 1042 arrived damaged. Can I return it, and how long do I have?",
});
const model = loadRecordedModel(
  join(process.cwd(), "fixtures", "recorded", `spanhound-investigation-${variant}.json`),
);

const telemetry = initTelemetry({
  dsn: process.env.SENTRY_DSN,
  spoolDir,
  runId,
  agentName: "Spanhound",
  conversationId: runId,
  environment: variant === "broken" ? "investigator-broken" : "investigator-fixed",
  release: "spanhound-investigator",
});
console.log(telemetry.mode === "sentry" ? "Sending spans to Sentry." : "No SENTRY_DSN: capturing spans to spool/.");
let investigation;
try {
  investigation = await runInvestigator({
    graph: patient,
    model,
    modelName: "authored-replay",
    provider: "spanhound",
    maxSteps: 8,
    ...(variant === "fixed" ? { maxObservationChars: 600 } : {}),
  });
  await telemetry.flush();
} finally {
  await telemetry.shutdown();
}

const spoolFile = join(spoolDir, `${runId}.json`);
const outFile = values.out || join(traceDir, `${runId}.json`);
copyFileSync(spoolFile, outFile);

const parsed = parseTrace(readFileSync(spoolFile, "utf8"));
if (!parsed.ok) throw new Error(parsed.error.message);
const selfGraph = buildRunGraph(parsed.value, { id: runId, patient: "Spanhound" });
const { findings } = runDetectors(selfGraph);
const score = scoreRun(selfGraph, findings);

console.log(`\n== ${runId} ==`);
console.log("status:", investigation.agent.status, "steps:", investigation.agent.steps.length);
console.log("model calls:", selfGraph.modelCalls.length, "tool calls:", selfGraph.toolCalls.length);
console.log("input tokens:", selfGraph.usage.inputTokens, "output:", selfGraph.usage.outputTokens);
console.log("findings:", findings.map((f) => `${f.detector}(${Math.round(f.score)})`).join(", ") || "none");
console.log("waste share:", score.tokenWasteShare);
console.log("trace:", outFile);
