# Product spec — Spanhound

**One line:** Spanhound reads an agent run like a senior engineer would, points at the exact span
that wasted your tokens, and proves a fix by replaying the run.

## Problem

Agent observability tools show you a waterfall. A waterfall is a record, not a diagnosis. When a run
"finishes successfully" but costs 4× what it should, an engineer still has to:

1. read dozens of spans by hand,
2. notice the same tool was called twice with the same arguments,
3. notice a tool returned an error the model never acknowledged,
4. add up which payload is dominating input tokens,
5. guess a fix, and
6. re-run and eyeball whether it helped.

That loop is slow, subjective, and repeated by every team independently.

## Target user

An engineer who ships an LLM agent and already has traces (Sentry, OTel, or a JSON export). They are
on call, the bill doubled, and the agent's answer was wrong while every span was green.

## The single core workflow

1. **Load** a run: drag a trace JSON file, pick a recorded demo run, or pull from the local Sentry
   envelope spool.
2. **Analyze**: the investigator agent walks the run with tools (`list_spans`, `get_span`,
   `token_rollup`, `find_repeats`, `tool_health`, `claim_support`) and ranks findings.
3. **Inspect**: each finding links to the exact span, the quoted payload, and the arithmetic
   ("3 calls × 8,412 tokens re-sent the same file = 62% of input tokens").
4. **Fix**: each finding carries a concrete patch (schema fix, cache key, typed empty result,
   truncation marker, grounding check).
5. **Prove**: replay the same task with the patch applied; the before/after panel shows steps,
   tool errors, input tokens, and task success.

## The "aha" moment

The before/after: the fixed run costs 41% fewer input tokens and the answer becomes correct,
without changing the prompt. The trace, not the prompt, was the bug.

## Why Sentry specifically

Sentry spans are the input format and the output telemetry. Spanhound consumes `gen_ai.*` span
attributes (model calls, tool calls, token usage) and instruments itself with the same schema, so its
own investigation appears in the AI Agents dashboard and its Conversations view. It is a native
citizen of the trace ecosystem, not a parser bolted onto logs.

## Non-goals (v1)

- Hosting or proxying agent traffic.
- Framework-specific SDK wrappers (we accept generic OTel/Sentry JSON).
- Automatic code patching of the user's repo (we produce a patch plan, not a PR).
- Multi-tenant auth, billing, team features.
- Training or fine-tuning anything.

## Success signal

A judge can open the live console, click "Analyze demo run", and see a ranked finding with span
evidence within 10 seconds of first paint, with no setup.
