import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { AgentRunResult } from "../agent/loop.js";
import type { ModelAdapter } from "../agent/types.js";
import { runDetectors } from "../detect/engine.js";
import { defaultDetectors } from "../detect/engine.js";
import { tokenWaste } from "../detect/rank.js";
import { initTelemetry, Sentry } from "../telemetry/sentry.js";
import { withForensicsSpan, captureRunError } from "../telemetry/spans.js";
import { buildRunGraph } from "../trace/runGraph.js";
import { parseTrace } from "../trace/parse.js";
import type { RunGraph } from "../trace/types.js";
import { runShelfmate, type DemoTask } from "./shelfmate.js";
import type { PatientBugs, PatientMode } from "./tools.js";

export interface PatientRunOptions {
  task: DemoTask;
  mode: PatientMode;
  bugs?: PatientBugs;
  model: ModelAdapter;
  spoolDir: string;
  runId?: string;
  modelName?: string;
  provider?: string;
  maxSteps?: number;
  /** Sentry environment label; defaults to buggy-config / fixed-config so the runs can be compared. */
  environment?: string;
  /** Sentry release label. */
  release?: string;
}

export interface PatientRunOutput {
  runId: string;
  agent: AgentRunResult;
  graph: RunGraph;
  success: boolean;
  spoolFile?: string;
}

/** Runs one Shelfmate task end to end with Sentry instrumentation and returns the reconstructed run. */
export async function runPatientScenario(options: PatientRunOptions): Promise<PatientRunOutput> {
  const runId =
    options.runId ??
    `${options.task.id}-${options.mode}-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const telemetry = initTelemetry({
    dsn: process.env.SENTRY_DSN,
    spoolDir: options.spoolDir,
    runId,
    agentName: "Shelfmate",
    conversationId: runId,
    environment:
      options.environment ?? (options.mode === "buggy" ? "buggy-config" : "fixed-config"),
    release: options.release ?? "spanhound-demo",
  });

  try {
    return await Sentry.startNewTrace(async () => {
    const agent = await runShelfmate({
      task: options.task.prompt,
      mode: options.mode,
      ...(options.bugs ? { bugs: options.bugs } : {}),
      model: options.model,
      ...(options.modelName ? { modelName: options.modelName } : {}),
      ...(options.provider ? { provider: options.provider } : {}),
      ...(options.maxSteps ? { maxSteps: options.maxSteps } : {}),
    });
    await telemetry.flush();

    const spoolFile = join(options.spoolDir, `${runId}.json`);
    let graph = buildRunGraph([], { id: runId, patient: "Shelfmate", task: options.task.prompt });
    try {
      const parsed = parseTrace(readFileSync(spoolFile, "utf8"));
      if (parsed.ok) {
        graph = buildRunGraph(parsed.value, {
          id: runId,
          patient: "Shelfmate",
          task: options.task.prompt,
        });
      }
    } catch {
      // no spool (real DSN mode): the graph is only used for local display
    }

    const success = options.task.success(agent.finalText);
    // One span carries the forensics outcome as queryable attributes, so Sentry
    // can compare environments (avg(spanhound.findings) grouped by environment).
    const waste = tokenWaste(graph);
    await withForensicsSpan(runId, async () => {
      const { findings } = runDetectors(graph);
      if (!success) {
        // A failed run should show up in Sentry Issues, linked to this trace.
        captureRunError(new Error(`Shelfmate task failed: ${options.task.id} (${options.mode})`), {
          runId,
          mode: options.mode,
          agent: "Shelfmate",
          status: agent.status,
        });
      }
      return {
        findings: findings.length,
        detectors: defaultDetectors.length,
        tokensWasted: waste.wasted,
        wasteShare: waste.share,
        taskSuccess: success,
      };
    });
    await telemetry.flush();

    return { runId, agent, graph, success, spoolFile };
    });
  } finally {
    await telemetry.shutdown();
  }
}
