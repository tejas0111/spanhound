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

export interface DemoBundle {
  buggy: AnalysisReport;
  fixed: AnalysisReport;
  comparison: ComparisonReport;
  /** Spanhound's investigator run, before and after its own fixes. */
  selfAudit?: { before: AnalysisReport; after: AnalysisReport };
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
  return {
    buggy: { ...buggy, comparison },
    fixed: { ...fixed, comparison },
    comparison,
    ...(selfAudit ? { selfAudit } : {}),
  };
}
