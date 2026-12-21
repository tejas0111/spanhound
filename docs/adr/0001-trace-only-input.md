# 0001. Traces are the only input

- Status: Accepted
- Date: 2026-12-21
- Deciders: Spanhound contributors

## Context

Debugging an agent usually means correlating logs, source code, dashboards and guesswork. A trace already contains the causal chain: model messages, tool arguments and results, token usage, timings and statuses. Anything Spanhound claims should be reproducible from that record, not from an operator's memory of what the code probably did.

## Decision

Treat spans as the sole input. `src/trace/parse.ts` normalizes Sentry envelope spools, Sentry span/transaction JSON, OTel `resourceSpans` and bare span arrays. `src/trace/runGraph.ts` reconstructs a `RunGraph` (turns, model calls, tool calls, usage, final answer). Spanhound does not scrape logs or require source access.

## Consequences

- The analyzer is portable across any agent framework that exports spans, and every finding can cite the exact span it came from.
- Diagnosis is limited to what was recorded. Missing attributes mean estimated tokens or skipped checks, not recovered ground truth.
- Exporters must emit the `gen_ai.*` attributes the pipeline understands.
- Traces carry prompts and tool payloads, so they are sensitive by default and need redaction before sharing.
