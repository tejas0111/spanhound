import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OpenAICompatibleModel } from "../src/agent/adapters/openaiCompatible.js";
import { RecordingModel } from "../src/agent/adapters/recorded.js";
import { runPatientScenario } from "../src/patient/run.js";
import { runDetectors } from "../src/detect/engine.js";
import { DEMO_TASKS } from "../src/patient/shelfmate.js";

const modelName = "meta-llama/Llama-3.1-8B-Instruct";
const task = DEMO_TASKS.find((t) => t.id === "damaged-return")!;
const outDir = "/data/tmp/live-eval";
mkdirSync(outDir, { recursive: true });
const results: unknown[] = [];
for (const mode of ["buggy", "fixed"] as const) {
  for (let i = 1; i <= 5; i++) {
    const live = new OpenAICompatibleModel({
      endpoint: "https://api.hub.sybil.com/v1/chat/completions",
      apiKey: process.env.OPENAI_API_KEY!,
      label: "openai-compatible",
      retries: 5,
      retryDelayMs: 9000,
      timeoutMs: 90000,
    });
    const rec = new RecordingModel(live, "Shelfmate", modelName, "https://api.hub.sybil.com/v1/chat/completions");
    let row: Record<string, unknown>;
    try {
      const out = await runPatientScenario({
        task, mode, model: rec, spoolDir: join(process.cwd(), "spool"),
        runId: `live-eval-llama8b-${mode}-${i}`, modelName, provider: "openai-compatible", maxSteps: 6,
      });
      rec.save(join(outDir, `llama8b-${mode}-${i}.json`));
      const { findings } = runDetectors(out.graph);
      row = {
        mode, i, status: out.agent.status, success: out.success, steps: out.agent.steps.length,
        calls: out.graph.modelCalls.length, tools: out.graph.toolCalls.length,
        toolErrors: out.graph.toolCalls.filter((c) => c.isError).length,
        input: out.graph.usage.inputTokens, output: out.graph.usage.outputTokens,
        findings: findings.map((f) => f.detector),
      };
    } catch (e) {
      row = { mode, i, error: String(e).slice(0, 200) };
    }
    results.push(row);
    writeFileSync(join(outDir, "results.json"), JSON.stringify(results, null, 1));
    console.log(JSON.stringify(row));
    await new Promise((r) => setTimeout(r, 25000));
  }
}
console.log("DONE");
