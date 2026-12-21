# Submission landscape (Sentry Agent Tracing Challenge, Dec 2026)

Observed on the live `#sentrychallenge` tag page and launch-post comments, 2026-12-21.
This is a qualitative survey of titles/teasers, not a full read of every entry.

## What most entries are doing

- A single-purpose agent (support desk, invoice audit, FAQ, research, bounty hunting, MCP security)
  plus one Sentry trace.
- The narrative arc is nearly always: "it looked fine → the trace showed X → I fixed it."
- Recurring pathologies: duplicate tool calls, silent tool failures, wasted tokens, context overflow,
  retry loops, wrong timezone, tool schema mismatch, the agent claiming success.
- Most posts stop at *diagnosis*. Few ship a reusable tool; fewer prove the fix with a re-run.

## What strong entries have in common

1. A concrete number attached to a concrete span ("87,297 tokens", "11 of 12 tool calls failed").
2. A before/after, not just a before.
3. A title that is a finding, not a topic ("My fastest agent failed all nine restore checks").
4. The Sentry screenshot is load-bearing: you can see the span where the story turns.
5. A working artifact beyond the post (repo, live link, video).

## Where the field is weak (our opening)

- Almost nobody builds a tool that *analyzes agent runs generically*. Most analyze their own agent only.
- Token waste is usually reported as one aggregate number, not attributed to a specific repeated payload.
- "Fixes" are usually prompt tweaks. Tool-contract fixes are rarer and more durable.
- Very few posts show a re-run proving the fix worked, with the same measurement harness.
- Almost no one shows the *cost of the analysis agent itself* (the recursive trace).

## Competitive entries noted

- Context Autopsy (7vignesh) — silent semantic failures, 359 spans, counterfactual replay. Close to our theme; strongest overlap.
- "Sentry priced my Claude Code runs 20% low..." (jaypokale) — cost-model angle.
- "My agent's traces said its tool calls worked. The MCP server had failed 115 of 115." (malbolged) — broken tool calls.
- "I traced a 1.5B open-weight agent on a 4 GB laptop..." (agebreakcoprog) — open-weight angle.
- "100% HTTP 200 OK, 0% Task Success" (muziyongshixin) — silent MCP retry loops.

Implication: "silent tool failure" is table stakes now. To stand out we need a *product* with a
repeatable workflow, not one anecdote: ingest any trace, produce evidence-linked findings, then
prove a fix by replaying the run.
