import type { Detector } from "../types.js";
import { clip, nextModelCall, shortHash } from "../util.js";

export const ignoredToolError: Detector = {
  id: "ignored_tool_error",
  title: "Tool error the model never acknowledged",
  run(graph) {
    const findings: ReturnType<Detector["run"]> = [];
    for (const call of graph.toolCalls) {
      if (!call.isError) continue;
      const next = nextModelCall(graph, call.spanId);
      if (!next) continue;

      // The error is necessarily in the prompt (it was fed back as an observation),
      // so only the model's response can show whether it acted on it.
      const outputAcknowledges =
        /error|failed|invalid|could not|couldn't|unable|retry|instead/i.test(next.text) ||
        next.toolRequests.some((req) => req.name === call.tool) ||
        // JSON-protocol agents name the tool in plain text instead of structured calls.
        next.text.includes(call.tool);

      if (outputAcknowledges) continue;

      findings.push({
        id: `ignored_tool_error:${call.tool}:${shortHash(call.spanId)}`,
        detector: this.id,
        severity: 4,
        score: 84,
        title: `${call.tool} failed and the model moved on`,
        explanation:
          `The tool span ended with an error, but the next model response neither mentioned it nor retried the tool. ` +
          `The agent answered as if the call had succeeded, even though the error was in its prompt.`,
        evidence: [
          {
            spanId: call.spanId,
            kind: "tool",
            quote: clip(call.resultText),
            metric: "tool error",
          },
          {
            spanId: next.spanId,
            kind: "model",
            quote: clip(next.text || "(no text output)"),
            metric: "next model response",
          },
        ],
        metrics: { toolErrors: 1 },
        fix: {
          id: "surface_tool_errors",
          kind: "error_contract",
          summary: "Return tool errors as a typed observation the model must read",
          detail:
            "Wrap tool execution so failures become `{ ok: false, error: { code, message, retryable } }` fed back as a `tool` message, and add a system rule: if a tool returns ok:false, either retry with corrected arguments or state the limitation. Never let an exception path produce an empty string.",
        },
      });
    }
    return findings;
  },
};
