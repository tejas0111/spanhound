import { runAgentLoop, type AgentRunResult, type AgentTool } from "./loop.js";
import type { ModelAdapter } from "./types.js";
import { runDetectors } from "../detect/engine.js";
import type { Finding } from "../detect/types.js";
import type { RunGraph } from "../trace/types.js";
import { clip, modelCallsAfter, tokensOf } from "../detect/util.js";

export interface Investigation {
  agent: AgentRunResult;
  narrative: string;
}

/** Tools the investigator can use to examine a run. Every tool reads the same RunGraph. */
export function createInvestigationTools(graph: RunGraph): AgentTool[] {
  const findings: Finding[] = runDetectors(graph).findings;

  return [
    {
      name: "list_spans",
      description: "List the spans in the run in order, with ids, ops, durations and status.",
      signature: "limit?: number",
      async execute(args) {
        const limit = Math.min(Number(args.limit ?? 60) || 60, 200);
        return graph.spans.slice(0, limit).map((span) => ({
          spanId: span.spanId,
          op: span.op,
          name: span.name,
          durationMs: Math.round(span.endMs - span.startMs),
          status: span.status,
        }));
      },
    },
    {
      name: "get_span",
      description: "Read one span's attributes. Long values are clipped with a marker.",
      signature: "spanId: string",
      async execute(args) {
        const span = graph.spans.find((s) => s.spanId === String(args.spanId));
        if (!span) return { ok: false, error: `no span ${String(args.spanId)}` };
        const attributes: Record<string, string> = {};
        for (const [key, value] of Object.entries(span.attributes)) {
          attributes[key] =
            typeof value === "string" && value.length > 300
              ? `${value.slice(0, 300)}… [clipped ${value.length - 300} chars]`
              : String(value);
        }
        return {
          spanId: span.spanId,
          parentSpanId: span.parentSpanId ?? null,
          op: span.op,
          name: span.name,
          startMs: span.startMs,
          endMs: span.endMs,
          status: span.status,
          attributes,
        };
      },
    },
    {
      name: "token_rollup",
      description: "Token totals for the run, plus per-tool payload size and how often it was re-sent.",
      signature: "no arguments",
      async execute() {
        return {
          inputTokens: graph.usage.inputTokens,
          outputTokens: graph.usage.outputTokens,
          totalTokens: graph.usage.totalTokens,
          cachedInputTokens: graph.usage.cachedInputTokens,
          estimatedSpans: graph.usage.estimatedSpans,
          modelCalls: graph.modelCalls.length,
          perTool: graph.toolCalls.map((call) => {
            const resultTokens = tokensOf(call.resultText);
            const resends = modelCallsAfter(graph, call.spanId).length;
            return {
              tool: call.tool,
              spanId: call.spanId,
              resultTokens,
              resends,
              resentTokens: resultTokens * resends,
              isError: call.isError,
            };
          }),
        };
      },
    },
    {
      name: "find_repeats",
      description: "Group tool calls by tool and normalized arguments to reveal repeated work.",
      signature: "no arguments",
      async execute() {
        const groups = new Map<string, string[]>();
        for (const call of graph.toolCalls) {
          const key = `${call.tool} ${JSON.stringify(call.args)}`;
          groups.set(key, [...(groups.get(key) ?? []), call.spanId]);
        }
        return [...groups.entries()]
          .filter(([, ids]) => ids.length > 1)
          .map(([key, ids]) => ({ call: key, count: ids.length, spanIds: ids }));
      },
    },
    {
      name: "tool_health",
      description: "Per-tool call counts, error counts and the first error message for each tool.",
      signature: "no arguments",
      async execute() {
        const byTool = new Map<string, { calls: number; errors: number; firstError?: string }>();
        for (const call of graph.toolCalls) {
          const entry = byTool.get(call.tool) ?? { calls: 0, errors: 0 };
          entry.calls += 1;
          if (call.isError) {
            entry.errors += 1;
            entry.firstError ??= clip(call.resultText, 200);
          }
          byTool.set(call.tool, entry);
        }
        return [...byTool.entries()].map(([tool, stats]) => ({ tool, ...stats }));
      },
    },
    {
      name: "claim_support",
      description:
        "Check whether a claim is supported by any tool output, the user task, or the final answer. Returns matching span ids and quotes.",
      signature: "claim: string",
      async execute(args) {
        const claim = String(args.claim ?? "").toLowerCase().trim();
        if (!claim) return { ok: false, error: "claim is required" };
        const needle = claim.split(/\s+/).slice(0, 6).join(" ");
        const sources: Array<{ spanId: string; text: string }> = [
          ...graph.toolCalls.map((call) => ({ spanId: call.spanId, text: call.resultText })),
          ...graph.modelCalls.map((call) => ({ spanId: call.spanId, text: call.text })),
        ];
        const matches = sources
          .filter((source) => source.text.toLowerCase().includes(needle))
          .slice(0, 5)
          .map((source) => {
            const at = source.text.toLowerCase().indexOf(needle);
            return { spanId: source.spanId, quote: clip(source.text.slice(Math.max(0, at - 60), at + 160)) };
          });
        return { claim, supported: matches.length > 0, matches };
      },
    },
    {
      name: "run_detectors",
      description: "Run all pathology detectors and return the ranked findings with evidence span ids.",
      signature: "no arguments",
      async execute() {
        return findings.slice(0, 5).map((finding) => ({
          id: finding.id,
          detector: finding.detector,
          severity: finding.severity,
          score: Math.round(finding.score),
          title: finding.title,
          explanation: clip(finding.explanation, 260),
          evidence: finding.evidence
            .slice(0, 3)
            .map((e) => ({ spanId: e.spanId, quote: clip(e.quote, 100) })),
        }));
      },
    },
  ];
}

const PERSONA =
  "You are Spanhound, a forensic analyst for AI agent runs. You are given one run's spans (model calls, tool calls, token usage) and you must explain what went wrong with evidence, then recommend one concrete fix. You never invent a finding: call run_detectors and cite the span ids it returns.";

const RULES = [
  "Start with token_rollup and tool_health. Then call run_detectors. For the top finding, call get_span on its evidence span ids to confirm the quote before you explain it.",
  "If a claim in the final answer is suspicious, call claim_support with the exact claim.",
  "Finish with at most 120 words: the top problem, its evidence, and the fix. Use plain language, no buzzwords.",
];

export interface InvestigatorOptions {
  graph: RunGraph;
  model: ModelAdapter;
  modelName: string;
  provider: string;
  maxSteps?: number;
  /** Cap on tool observations kept in the conversation history. */
  maxObservationChars?: number;
}

export async function runInvestigator(options: InvestigatorOptions): Promise<Investigation> {
  const agent = await runAgentLoop({
    agentName: "Spanhound",
    model: options.model,
    modelName: options.modelName,
    provider: options.provider,
    persona: PERSONA,
    task: `Investigate this agent run.\nAgent: ${options.graph.patient}\nTask: ${options.graph.task}\nModel calls: ${options.graph.modelCalls.length}\nTool calls: ${options.graph.toolCalls.length}\nInput tokens: ${options.graph.usage.inputTokens}\nOutput tokens: ${options.graph.usage.outputTokens}\nFinal answer: ${clip(options.graph.finalAnswer, 300)}`,
    tools: createInvestigationTools(options.graph),
    maxSteps: options.maxSteps ?? 8,
    ...(options.maxObservationChars !== undefined
      ? { maxObservationChars: options.maxObservationChars }
      : {}),
    rules: RULES,
  });
  return { agent, narrative: agent.finalText };
}
