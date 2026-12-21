# Idea scorecard

Ten candidates, scored 1–5 on each axis. `Sentry depth` = how much the project depends on real agent
tracing data rather than mentioning Sentry. `Feasibility` accounts for this sandbox: no LLM API key,
no Sentry account, CPU-starved local inference.

| # | Idea | Novelty | Depth | Demo | Useful | Sentry depth | Feasibility | Total |
|---|------|--:|--:|--:|--:|--:|--:|--:|
| 1 | **Spanhound** — trace-forensics agent: ingest a run, rank pathologies with span-level evidence, propose a fix, replay to prove it | 5 | 5 | 5 | 5 | 5 | 4 | **29** |
| 2 | Grounding auditor — check every claim in the final answer against tool outputs | 5 | 3 | 5 | 4 | 5 | 4 | 26 |
| 3 | Trace-diff regression radar — compare two runs of the same task | 4 | 4 | 4 | 4 | 5 | 4 | 25 |
| 4 | Replay/bisect harness for failed agent runs | 4 | 5 | 3 | 4 | 5 | 3 | 24 |
| 5 | Budget Cop — runtime token budget guard with Sentry accounting | 4 | 3 | 4 | 4 | 4 | 4 | 23 |
| 6 | MCP contract fuzzer — probe an MCP server for broken tool schemas | 4 | 4 | 4 | 4 | 4 | 3 | 23 |
| 7 | Context ledger — attribute every input token to its source | 3 | 3 | 4 | 4 | 5 | 4 | 23 |
| 8 | Local flight recorder for local-dev agents | 3 | 3 | 4 | 3 | 5 | 4 | 22 |
| 9 | Hallucinated-tool-call detector | 3 | 2 | 3 | 4 | 4 | 5 | 21 |
| 10 | Prompt-injection canary harness | 3 | 3 | 4 | 3 | 4 | 4 | 21 |

## Winner: Spanhound (29/30)

**Why:** it is the only candidate where the Sentry trace *is* the product's raw material and the
product's output is itself traceable. It absorbs the runner-up ideas as detectors (grounding is one
of them), it demos in one screen, and it is useful to anyone who has ever shipped an agent.
Feasibility is 4, not 5, only because a live model needs an API key; the analyzer and the
replay-driven demo work without one.

## Rejected (and why)

- **Grounding auditor alone (26):** razor-sharp demo, but one detector is a feature, not a product.
  Folded into Spanhound as `ungrounded_claim`.
- **Trace-diff radar (25):** great depth, but the demo requires two comparable runs and the story is
  harder to tell in 90 seconds. Folded in as the "before/after replay" view.
- **Replay/bisect harness (24):** the hardest engineering, the weakest demo. Replay is kept as a
  verification step, not the product.
- **Budget Cop (23):** enforcement logic is mostly plumbing, and a "$0 local model" makes budget
  demos weak.
- **MCP contract fuzzer (23):** timely, but MCP setup would eat the time budget and dilute the
  Sentry-first story.
- **Context ledger (23):** pretty chart, no conclusion. Its token attribution lives inside
  Spanhound's `context_bloat` finding.
- **Flight recorder (22):** solves a problem the Sentry SDK already solves.
- **Hallucinated-tool detector (21):** too easy once you have the trace; a detector, not a product.
- **Injection canary harness (21):** security-adjacent but the trace story is thin.
