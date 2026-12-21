---
title: "I built an agent that autopsies agents. Then Sentry autopsied it."
published: false
tags: devchallenge, sentrychallenge, ai, agents
---

*This is a submission for the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02)*

Every span in my support agent's trace was green. The answer was still wrong.

That is the failure mode I keep hitting: nothing crashes, the logs are clean, and the reply is
confident and unsupported. So I built **Spanhound**, an agent that reads one agent run and tells you
what actually went wrong, with the span IDs to prove it. Then I pointed the same forensic loop at
Spanhound itself. What came back was less flattering: 10,527 input tokens, a detector pass run
twice, and a false positive in my own grounding check.

## What I Built

**Spanhound** is a trace-forensics agent for AI agents. It ingests one run in Sentry's `gen_ai` span
shape (or OTel JSON, or a bare span array), reconstructs the run, and produces ranked findings that
each cite exact span IDs and quote the payload they blame. Every finding carries a concrete fix.
Then it replays the same task with the fix applied and diffs the two traces.

- **Who it's for:** engineers who already have traces and are staring at a run that "succeeded"
  but cost too much or answered wrong.
- **Model and harness:** a custom TypeScript agent loop (no agent framework), a JSON
  action-per-turn protocol, and pluggable model adapters (any OpenAI-compatible endpoint, or a
  recorded conversation for deterministic replay). The demo patient is Shelfmate, a bookstore
  support agent with four planted tool-contract bugs.
- **What ships:** a CLI (`spanhound demo|analyze|replay`), a Hono API, a React console, a docs
  site, 46 tests including a real-browser end-to-end test, Docker, and CI.

## Demo

- **Live console:** https://3000-agrij76ilu7td2ow75y7y46w24.instabox.tech
- **Video:** 85-second walkthrough (`video/out/spanhound-demo.mp4`) with a 60-second cut for social.

## Code

The repository is included with the submission (no public remote was configured in the build
environment). <!-- TODO: add the public repo URL before publishing. -->

## How I Traced My Agent with Sentry

I used `@sentry/node` 11 and instrumented the agent manually, following Sentry's Node.js agent
tracing guide. The root of a run is one `gen_ai.invoke_agent` span. Every model request is a sibling
`gen_ai.chat` span with the request attributes set before the call and the response attributes and
token usage set after. Every tool execution is a `gen_ai.execute_tool` span with its arguments and
result. I call `Sentry.setConversationId()` so all turns of a run group in the Conversations view,
and I capture errors with the run id and patient attached as context.

The part I like most is a custom span, `spanhound.forensics`, which carries the outcome of the
forensics pass as queryable attributes: `spanhound.findings`, `spanhound.detectors`,
`spanhound.tokens_wasted`, `spanhound.waste_share`.

```ts
await Sentry.startSpan({
  op: "gen_ai.chat",
  name: `chat ${model}`,
  attributes: {
    "gen_ai.operation.name": "chat",
    "gen_ai.request.model": model,
    "gen_ai.provider.name": provider,
    "gen_ai.agent.name": "Spanhound",
    "gen_ai.input.messages": JSON.stringify(messages),
  },
}, async (span) => {
  const result = await model.chat(messages);
  span.setAttributes({
    "gen_ai.response.model": result.model,
    "gen_ai.output.messages": JSON.stringify(result.messages),
    "gen_ai.usage.input_tokens": result.usage.inputTokens,
    "gen_ai.usage.output_tokens": result.usage.outputTokens,
  });
  return result;
});
```

One honest note on setup: this build environment had no Sentry DSN or account, so the SDK runs
against a placeholder DSN with a file transport and writes the exact same span envelopes to a local
spool instead of sending them. Setting `SENTRY_DSN` switches to the real transport with no other
code change. The instrumentation is identical either way.

## What the Traces Showed

### 1. How the agent performs (latency, tokens, cost)

The broken Shelfmate run: **6 model calls, 5 tool calls (3 errors), 3,251 input tokens, 120 output
tokens, 5 findings, task failed.** The fixed run: **3 model calls, 2 tool calls (0 errors), 1,292
input tokens, 82 output tokens, 0 findings, task passed.**

Token usage is exact. Latency is not meaningful in the replay demo (the model conversation is
replayed, so the whole run is milliseconds); what the spans show is relative cost and structure.
Cost is $0 in the demo because the replay is local. The investigator's own run was the expensive
one: **10,527 input tokens across 6 model calls.**

### 2. What went wrong

- **A retry loop with an error the model never saw.** `lookup_order` was called three times with
  identical arguments. The tool threw `TypeError: orderId must be a string, received number`, and the
  next model calls neither contained that error nor changed strategy.
- **A silent empty result answered as fact.** `check_policy` returned `{ matches: [] }` with a
  success status. Two model calls later the answer stated a 30-day return window.
- **An ungrounded claim.** The final answer asserted `30 days` and `3-5 business days`; no tool
  output contained either.
- **One payload dominating the context.** A 1,200-character order history was re-sent on every
  later turn: 27% of the run's input tokens.
- **Duplicate calls.** The same `lookup_order` request appeared three times with byte-identical
  arguments.
- **On Spanhound itself:** the investigator ran `run_detectors` twice with identical arguments, and
  one tool result accounted for ~40% of its input tokens.

### 3. How I fixed it

Tool contracts first, because they were the cheapest durable fix:

- `lookup_order` now coerces the id and raises a typed `not_found` error instead of an empty object.
- `check_policy` does fuzzy topic matching and raises a typed `not_found` instead of returning an
  empty success.
- `get_order_history` pages explicitly and appends `[truncated: N chars omitted; call ... page 2]`.
- `search_books` returns a compact projection and memoizes by normalized arguments.
- The agent's rules changed from "if a tool returns no matches, answer from general knowledge" to
  "if a tool returns no matches or an error, say you could not verify it".

The result is the table above: 60% fewer input tokens, zero tool errors, zero findings, and the
task passes.

For the investigator, I capped tool observations in the conversation history
(`maxObservationChars`), made `run_detectors` return a compact top-5, clipped `get_span` attributes,
and fixed `context_bloat` to measure the payload that actually appears in later model inputs instead
of assuming a full re-send. The second investigation: **4,452 input tokens (-58%), 0 findings.**

The best bug was in the detector, not the agent. My `ungrounded_claim` check flagged Spanhound's own
summary because `30-day` and `30 days` normalized differently. The trace showed the check was wrong,
not the agent. That is the whole point of tracing an agent that reads traces: the defect moves up a
level and the method still finds it.

## Traces and Screenshots

Product screenshots (real captures of the running console):

<!-- TODO before publishing: add Sentry dashboard screenshots.
  1. Set SENTRY_DSN in .env
  2. npm run demo
  3. Capture: Dashboards -> AI Agents (Overview, Models, Tools), the AI Spans view of a trace, Conversations
  4. Insert them here with a one-line caption each, and delete this TODO. -->

## Bonus

- **Broken tool calls:** three `lookup_order` calls failed with a schema/implementation mismatch and
  the model kept going as if they had succeeded.
- **Wasted tokens:** 27% of the Shelfmate run and ~40% of the investigator run were re-sent
  payloads. The investigator fix cut its input tokens by 58%.
- **Conversations:** every run sets a conversation id, so the chat transcript groups under one
  conversation instead of scattered spans.

## What I Learned

1. A trace is a debugging interface, not a dashboard. The useful view is a span with its exact input and
   output, next to its siblings.
2. The most valuable finding was in my detector, not my agent. Tooling needs the same forensic
   treatment as the thing it measures.
3. Tool contracts are the cheapest fix in agent engineering. Most of the waste was a schema and an
   implementation disagreeing.
