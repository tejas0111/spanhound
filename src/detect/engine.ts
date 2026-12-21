import type { RunGraph } from "../trace/types.js";
import type { Detector, Finding, RunScore, Severity } from "./types.js";
import { duplicateToolCall } from "./detectors/duplicateToolCall.js";
import { ignoredToolError } from "./detectors/ignoredToolError.js";
import { silentEmptyResult } from "./detectors/silentEmptyResult.js";
import { contextBloat } from "./detectors/contextBloat.js";
import { retryStorm } from "./detectors/retryStorm.js";
import { ungroundedClaim } from "./detectors/ungroundedClaim.js";
import { truncatedContext } from "./detectors/truncatedContext.js";

export const defaultDetectors: Detector[] = [
  duplicateToolCall,
  ignoredToolError,
  silentEmptyResult,
  contextBloat,
  retryStorm,
  ungroundedClaim,
  truncatedContext,
];

export interface DetectorFailure {
  detector: string;
  message: string;
}

/**
 * Run every detector. A detector bug must not take down an analysis, so
 * failures are reported alongside whatever findings were produced.
 */
export function runDetectors(
  graph: RunGraph,
  detectors: Detector[] = defaultDetectors,
): { findings: Finding[]; failures: DetectorFailure[] } {
  const findings: Finding[] = [];
  const failures: DetectorFailure[] = [];
  for (const detector of detectors) {
    try {
      findings.push(...detector.run(graph));
    } catch (error) {
      failures.push({
        detector: detector.id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { findings: sortFindings(findings), failures };
}

export function sortFindings(findings: Finding[]): Finding[] {
  return [...findings].sort(
    (a, b) =>
      b.score - a.score ||
      a.detector.localeCompare(b.detector) ||
      a.id.localeCompare(b.id),
  );
}
