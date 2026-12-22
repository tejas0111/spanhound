import type { Detector } from "../types.js";
import { clip, shortHash, stableStringify } from "../util.js";

/** Two attempts belong to the same storm only if they repeat the call or the failure. */
function sameAttempt(
  a: { tool: string; args: Record<string, unknown>; isError: boolean; resultText: string },
  b: { tool: string; args: Record<string, unknown>; isError: boolean; resultText: string },
): boolean {
  if (a.tool !== b.tool) return false;
  if (stableStringify(a.args) === stableStringify(b.args)) return true;
  return a.isError && b.isError && a.resultText.slice(0, 64) === b.resultText.slice(0, 64);
}

export const retryStorm: Detector = {
  id: "retry_storm",
  title: "Retry storm",
  run(graph) {
    const findings: ReturnType<Detector["run"]> = [];
    let run: typeof graph.toolCalls = [];

    const flush = () => {
      if (run.length >= 3) {
        const first = run[0]!;
        findings.push({
          id: `retry_storm:${first.tool}:${shortHash(run.map((c) => c.spanId).join(","))}`,
          detector: this.id,
          severity: 4,
          score: Math.min(100, 70 + run.length * 4),
          title: `${run.length} consecutive ${first.tool} attempts`,
          explanation:
            `The agent retried \`${first.tool}\` ${run.length} times in a row without changing strategy. ` +
            `Retries with the same arguments and the same failure cannot succeed; they only add latency and tokens.`,
          evidence: run.map((call) => ({
            spanId: call.spanId,
            kind: "tool" as const,
            quote: clip(`${stableStringify(call.args)} → ${call.resultText}`),
            metric: call.isError ? "error" : "ok",
          })),
          metrics: { attempts: run.length, errors: run.filter((c) => c.isError).length },
          fix: {
            id: "circuit_breaker",
            kind: "circuit_breaker",
            summary: "Stop after two identical failures and change strategy",
            detail:
              "Track (tool, arguments) failures in the loop. On the second identical failure, inject a system observation: 'This exact call failed twice. Do not repeat it; change arguments or use another tool.' After three, abandon the tool and report.",
          },
        });
      }
      run = [];
    };

    for (const call of graph.toolCalls) {
      const prev = run[run.length - 1];
      if (prev && sameAttempt(prev, call)) run.push(call);
      else {
        flush();
        run = [call];
      }
    }
    flush();
    return findings;
  },
};
