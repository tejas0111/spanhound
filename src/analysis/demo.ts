import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DEMO_TASKS } from "../patient/shelfmate.js";
import { buildRunGraph } from "../trace/runGraph.js";
import { parseTrace } from "../trace/parse.js";
import type { RunGraph } from "../trace/types.js";
import { analyzeGraph, compareReports } from "./analyze.js";
import type { AnalysisReport, ComparisonReport } from "./types.js";

export function fixturesDir(): string {
  return process.env.SPANHOUND_FIXTURES ?? join(process.cwd(), "fixtures");
}

export function loadTraceGraph(
  path: string,
  options: { id?: string; patient?: string; task?: string } = {},
): RunGraph {
  const parsed = parseTrace(readFileSync(path, "utf8"));
  if (!parsed.ok) throw new Error(`Could not parse ${path}: ${parsed.error.message}`);
  return buildRunGraph(parsed.value, options);
}

export interface DemoTaskRuns {
  id: string;
  label: string;
  task: string;
  buggy: AnalysisReport;
  fixed: AnalysisReport;
  comparison: ComparisonReport;
}

export interface DemoBundle {
  buggy: AnalysisReport;
  fixed: AnalysisReport;
  comparison: ComparisonReport;
  /** Spanhound's investigator run, before and after its own fixes. */
  selfAudit?: { before: AnalysisReport; after: AnalysisReport };
  /** Additional patient tasks (each with a broken and a fixed run). */
  extraTasks?: DemoTaskRuns[];
}

/** Loads the two frozen demo runs and assembles the before/after story. */
export function buildDemoBundle(): DemoBundle {
  const task = DEMO_TASKS.find((t) => t.id === "damaged-return");
  if (!task) throw new Error("demo task missing");
  const base = join(fixturesDir(), "traces");
  const buggyGraph = loadTraceGraph(join(base, "shelfmate-damaged-return-buggy.json"), {
    id: "shelfmate-damaged-return-buggy",
    patient: "Shelfmate",
    task: task.prompt,
  });
  const fixedGraph = loadTraceGraph(join(base, "shelfmate-damaged-return-fixed.json"), {
    id: "shelfmate-damaged-return-fixed",
    patient: "Shelfmate",
    task: task.prompt,
  });
  const generatedAt = "2026-12-21T17:30:00.000Z";
  const buggy = analyzeGraph(buggyGraph, { generatedAt });
  const fixed = analyzeGraph(fixedGraph, { generatedAt });
  const comparison = compareReports(buggy, fixed, {
    before: task.success(buggyGraph.finalAnswer),
    after: task.success(fixedGraph.finalAnswer),
  });
  const selfBefore = join(base, "spanhound-investigation-broken.json");
  const selfAfter = join(base, "spanhound-investigation-fixed.json");
  const selfAudit =
    existsSync(selfBefore) && existsSync(selfAfter)
      ? {
          before: analyzeGraph(loadTraceGraph(selfBefore, { id: "investigator-before" }), { generatedAt }),
          after: analyzeGraph(loadTraceGraph(selfAfter, { id: "investigator-after" }), { generatedAt }),
        }
      : undefined;

  const extraTasks = DEMO_TASKS.filter((t) => t.id !== "damaged-return").flatMap((extra) => {
    const buggyPath = join(base, `shelfmate-${extra.id}-buggy.json`);
    const fixedPath = join(base, `shelfmate-${extra.id}-fixed.json`);
    if (!existsSync(buggyPath) || !existsSync(fixedPath)) return [];
    const buggyGraph = loadTraceGraph(buggyPath, {
      id: `shelfmate-${extra.id}-buggy`,
      patient: "Shelfmate",
      task: extra.prompt,
    });
    const fixedGraph = loadTraceGraph(fixedPath, {
      id: `shelfmate-${extra.id}-fixed`,
      patient: "Shelfmate",
      task: extra.prompt,
    });
    const broken = analyzeGraph(buggyGraph, { generatedAt });
    const repaired = analyzeGraph(fixedGraph, { generatedAt });
    const taskComparison = compareReports(broken, repaired, {
      before: extra.success(buggyGraph.finalAnswer),
      after: extra.success(fixedGraph.finalAnswer),
    });
    return [
      {
        id: extra.id,
        label: extra.id.replace(/-/g, " "),
        task: extra.prompt,
        buggy: { ...broken, comparison: taskComparison },
        fixed: { ...repaired, comparison: taskComparison },
        comparison: taskComparison,
      },
    ];
  });

  // A real live pair (Llama-3.1-8B, one Sentry trace per configuration) so the console
  // shows the same run the write-up opens with, next to the frozen authored replay.
  const liveTask = DEMO_TASKS.find((t) => t.id === "damaged-return");
  const liveBuggyPath = join(base, "live-llama8b-buggy.json");
  const liveFixedPath = join(base, "live-llama8b-fixed.json");
  if (liveTask && existsSync(liveBuggyPath) && existsSync(liveFixedPath)) {
    const liveBuggyGraph = loadTraceGraph(liveBuggyPath, {
      id: "live-llama8b-buggy",
      patient: "Shelfmate",
      task: liveTask.prompt,
    });
    const liveFixedGraph = loadTraceGraph(liveFixedPath, {
      id: "live-llama8b-fixed",
      patient: "Shelfmate",
      task: liveTask.prompt,
    });
    const liveBroken = analyzeGraph(liveBuggyGraph, { generatedAt });
    const liveRepaired = analyzeGraph(liveFixedGraph, { generatedAt });
    const liveComparison = compareReports(liveBroken, liveRepaired, {
      before: liveTask.success(liveBuggyGraph.finalAnswer),
      after: liveTask.success(liveFixedGraph.finalAnswer),
    });
    extraTasks.push({
      id: "live-llama8b",
      label: "live Llama-3.1-8B",
      task: liveTask.prompt,
      buggy: { ...liveBroken, comparison: liveComparison },
      fixed: { ...liveRepaired, comparison: liveComparison },
      comparison: liveComparison,
    });
  }

  return {
    buggy: { ...buggy, comparison },
    fixed: { ...fixed, comparison },
    comparison,
    ...(selfAudit ? { selfAudit } : {}),
    ...(extraTasks.length > 0 ? { extraTasks } : {}),
  };
}
