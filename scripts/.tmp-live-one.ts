import { join } from "node:path";
import { OpenAICompatibleModel } from "../src/agent/adapters/openaiCompatible.js";
import { RecordingModel } from "../src/agent/adapters/recorded.js";
import { runPatientScenario } from "../src/patient/run.js";
import { runDetectors } from "../src/detect/engine.js";
import { DEMO_TASKS } from "../src/patient/shelfmate.js";

const modelName = process.argv[2]!;
const mode = (process.argv[3] ?? "buggy") as "buggy" | "fixed";
const slug = process.argv[4]!;
const task = DEMO_TASKS.find((t) => t.id === "damaged-return")!;
const live = new OpenAICompatibleModel({ endpoint: "https://api.hub.sybil.com/v1/chat/completions", apiKey: process.env.OPENAI_API_KEY!, label: "openai-compatible", retries: 4, retryDelayMs: 9000, timeoutMs: 90000 });
const recording = new RecordingModel(live, "Shelfmate", modelName, "https://api.hub.sybil.com/v1/chat/completions");
try {
  const out = await runPatientScenario({ task, mode, model: recording, spoolDir: join(process.cwd(), "spool"), runId: `live-${slug}-${mode}`, modelName, provider: "openai-compatible", maxSteps: 6 });
  recording.save(`/data/tmp/live-${slug}-${mode}.json`);
  const { findings } = runDetectors(out.graph);
  console.log("RESULT", slug, mode, "steps", out.agent.steps.length, "calls", out.graph.modelCalls.length, "tools", out.graph.toolCalls.length, "tokens", out.graph.usage.inputTokens, "/", out.graph.usage.outputTokens, "success:", out.success, "status:", out.agent.status);
  console.log("FINDINGS:", findings.map(f => `${f.detector}(${f.title})`).join(" | ") || "none");
  console.log("FINAL:", out.agent.finalText.slice(0, 260));
} catch (e) {
  console.log("ERR", String(e).slice(0, 200));
}
