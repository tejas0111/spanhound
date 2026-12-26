---
title: "I built an agent that autopsies agent traces. Then I turned it on itself."
published: false
tags: devchallenge, sentrychallenge, ai, agents
---

*This is a submission for the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02)*

The answer was wrong, and the trace already contained the reason: a tool call failed three times
with identical arguments, and a policy lookup that returned nothing got answered anyway.

So I built **Spanhound**, an agent that reads one agent run and tells you what actually went wrong,
with the span IDs to prove it. Then I pointed the same forensic loop at Spanhound itself. (The investigator
chooses what to inspect and explains it; the detectors produce the findings, so the model cannot invent
one.) What came
back was less flattering: 9,459 input tokens, a detector pass run twice, and a false positive in my
own grounding check.

## What I Built

**Spanhound** is a trace-forensics agent for AI agents. It ingests one run in Sentry's `gen_ai` span
shape (or OTel JSON, or a bare span array), reconstructs the run, and produces ranked findings that
each cite exact span IDs and quote the payload they blame. Every finding carries a concrete fix.
Then it replays the same task with the fix applied and diffs the two traces.

- **Who it's for:** engineers who already have traces and are staring at a run that "succeeded"
  but cost too much or answered wrong. It runs per release and per incident, so a regression is a
  new finding with a span attached, not a vibe in a dashboard.
- **Model and harness:** a custom TypeScript agent loop (no agent framework), a JSON
  action-per-turn protocol, and pluggable model adapters (any OpenAI-compatible endpoint, or a
  recorded conversation for deterministic replay). The demo patient is Shelfmate, a bookstore
  support agent with four planted tool-contract bugs.
- **What ships:** a CLI (`spanhound demo|analyze|replay`), a Hono API, a React console, a docs
  site, 85 tests including a real-browser end-to-end test, Docker, and CI.

## Demo

- **Live console:** <https://tejas0111.github.io/spanhound/app/> · **docs:** <https://tejas0111.github.io/spanhound/docs/> · **home:** <https://tejas0111.github.io/spanhound/>
  (static build with the demo bundle baked in; trace import needs the local server).
- **Video:** [![Spanhound demo](https://raw.githubusercontent.com/tejas0111/spanhound/master/video/out/poster.jpg)](https://raw.githubusercontent.com/tejas0111/spanhound/master/video/out/spanhound-demo.mp4)
  ([76-second walkthrough](https://raw.githubusercontent.com/tejas0111/spanhound/master/video/out/spanhound-demo.mp4), [51-second cut](https://raw.githubusercontent.com/tejas0111/spanhound/master/video/out/spanhound-demo-60s.mp4))

## Code

The code is at https://github.com/tejas0111/spanhound. 
## How I Traced My Agent with Sentry

I used `@sentry/node` 11 and instrumented the agent manually, following Sentry's Node.js agent
tracing guide. The root of a run is one `gen_ai.invoke_agent` span. Every model request is a child
`gen_ai.chat` span with the request attributes set before the call and the response attributes and
token usage set after. Every tool execution is a `gen_ai.execute_tool` span with its arguments and
result. I call `Sentry.setConversationId()` so all turns of a run group in the Conversations view,
and I capture errors with the run id and patient attached as context.

Sentry's local dev server (`@spotlightjs/spotlight`, the local envelope viewer that preceded
`sentry local` - not a Sentry project) ingested the demo during development via
`npm run sentry:local`:

```text
[TRACE] [SERVER] [gen_ai] invoke_agent Shelfmate [11 spans, 3 failed]
[TRACE] [SERVER] [gen_ai] invoke_agent Shelfmate [5 spans]
```

Eleven child spans and three failures for the broken run; five spans and no failures after the fix.
(Trace ids omitted.)

Here is a real tool span from the frozen demo trace
(`fixtures/traces/shelfmate-damaged-return-buggy.json`), produced by the same `@sentry/node`
instrumentation that writes the spool, with the attributes Sentry reads (trimmed):

```json
{
  "name": "execute_tool lookup_order",
  "span_id": "ad073903da5268cc",
  "trace_id": "25da141c0baf4d28bd2799a131259767",
  "parent_span_id": "9ae7945832596198",
  "start_timestamp": 1797873999.3489172,
  "end_timestamp": 1797873999.349352,
  "status": "error",
  "attributes": {
    "sentry.op": "gen_ai.execute_tool",
    "gen_ai.operation.name": "execute_tool",
    "gen_ai.agent.name": "Shelfmate",
    "gen_ai.tool.name": "lookup_order",
    "gen_ai.tool.call.arguments": "{\"orderId\":1042}",
    "gen_ai.tool.call.result": "{\"error\":\"TypeError: orderId must be a string, received number\"}",
    "error.type": "TypeError"
  }
}
```

Reading that span:

- `span_id` / `parent_span_id` - the tool is a child of the agent span `9ae7945832596198`; Sentry nests it under the run.
- `status: error` plus `error.type: TypeError` - this is what fills the Tool Errors widget and marks the span red in the AI Spans view.
- `gen_ai.tool.call.arguments` - the model passed `{"orderId":1042}`, a number, while the implementation wanted a string.
- `gen_ai.tool.call.result` - the exact `TypeError` the model received as its next observation.
- The next `chat` span's input **does** contain that string - and it re-requests the same tool with the same arguments. The model saw the error and repeated the call. That is finding 01, `ignored_tool_error`.

Without an account you can still inspect the exact span payloads the SDK produced:

```bash
npm run sentry:demo
jq '[.items[].payload | select(.attributes["sentry.op"] | startswith("gen_ai"))] | length' spool/sentry-demo-buggy.json
# 12 span items: 1 invoke_agent root + 6 chat + 5 execute_tool (Sentry counts the 11 children)
```

That spool file has the same span shape as a Sentry ingest envelope; the excerpt above uses the
frozen demo trace so its span IDs stay stable across runs, whereas a fresh `npm run sentry:demo`
generates new run-specific IDs.

The part I like most is a custom span, `spanhound.forensics`, which carries the outcome of the
forensics pass as queryable attributes: `spanhound.findings`, `spanhound.detectors`,
`spanhound.tokens_wasted`, `spanhound.waste_share`.

Because Sentry samples at the root, Spanhound ships a `tracesSampler` that keeps every
`gen_ai` span (and the routes that serve the agent) at 100% and inherits the parent decision otherwise,
so a whole agent run is never sampled away.

```ts
return Sentry.startSpan(
  { op: "gen_ai.chat", name: `chat ${model}`, attributes },
  async (span) => {
    const result = await fn();
    span.setAttributes({
      "gen_ai.response.model": result.responseModel ?? model,
      "gen_ai.output.messages": JSON.stringify([
        { role: "assistant", parts: [{ type: "text", content: result.text }] },
      ]),
      "gen_ai.usage.input_tokens": result.usage.inputTokens,
      "gen_ai.usage.output_tokens": result.usage.outputTokens,
      "gen_ai.usage.total_tokens": result.usage.inputTokens + result.usage.outputTokens,
    });
    return result;
  },
);
```

(Trimmed from `src/telemetry/spans.ts`; the real function also records tool-call parts, cached
tokens, finish reasons and provider-reported USD cost when present.)

Those attributes are what Sentry's AI Agents dashboards and Conversations view read
(Explore → Agents in current Sentry); I could not verify the rendered dashboard here. A schema pass against
[Sentry's AI Agents spec](https://develop.sentry.dev/sdk/telemetry/traces/modules/ai-agents/) and
[manual instrumentation guide](https://docs.sentry.io/platforms/javascript/guides/node/agent-tracing/manual-instrumentation/)
kept three details exact: `gen_ai.conversation.id` is stamped by Sentry's `ConversationId` integration
on every `gen_ai.*` span so a run groups in Conversations; the root `gen_ai.invoke_agent` span carries
`gen_ai.output.messages` plus aggregate `gen_ai.usage.*`; and when a model returns native tool calls,
the assistant `tool_call` part and the later `tool_call_response` part share one `id` so Sentry can
reconstruct the exchange. `gen_ai.cost.total_tokens` is forwarded only when the provider reports a
real USD cost - never estimated from a stale price table.

## What the Traces Showed

How I read the run - reconstructed from the spans, in the same tree Sentry's AI Spans view shows:

```text
invoke_agent Shelfmate                    1 root + 11 child spans · 13 ms · 3,251 in / 120 out
├── chat authored-replay ×6                3,251 input tokens, 120 output
└── execute_tool ×5
    ├── lookup_order  error  TypeError     ×3  (identical arguments)
    ├── get_order_history  ok              1,200 chars, silently cut
    └── check_policy  ok                   { matches: [] }
```

Start at the root, then read the tool children in order. The first error that is not
retried-with-a-change is where the model stopped learning; the first `ok` with an empty payload is
where it started guessing. The three failing spans are `ad073903da5268cc`, `aba08b3a7bef0c87` and
`a893a5c8f2ded59a` - the same IDs inside the finding evidence. Finding 01 (`ignored_tool_error`)
comes from the last `lookup_order` error; finding 03 (`silent_empty_result`) comes from
`check_policy`. That is the whole method: a finding is only a claim about spans you can open.

One finding end to end, so you can check it yourself:

```text
span 978d881b4cccc737  gen_ai.execute_tool  check_policy  status ok
  result: {"matches":[]}

span bdc441efcf85a567  gen_ai.chat          status ok
  output: "...damaged books can be returned within 30 days of purchase..."
```

The tool succeeded and returned nothing. The next model call answered anyway, and the number it
used (`30`) appears in no tool result. That is `silent_empty_result` plus `ungrounded_claim`, from two
spans and two quotes - no dashboard required.

### 1. How the agent performs (latency, tokens, cost)

| | broken | fixed |
| --- | --: | --: |
| model calls | 6 | 3 |
| tool calls | 5 (3 errors) | 2 (0 errors) |
| input / output tokens | 3,251 / 120 | 1,292 / 82 |
| findings | 6 | 0 |
| task | failed | passed |

Token usage is exact. Wall-clock latency here is milliseconds because the model conversation is
replayed; the span durations are real but not representative of a live model. The honest latency
proxy is structure: 6 model calls and 5 tool calls (3 failing retries) before, 3 and 2 after.

A second task on the same harness (`cheapest-book`, 8-book catalogue): **3 findings and
6,055 input tokens became 0 findings and 1,164 tokens (-81%)**, and the task went from
failed to passed. Same detectors, different trace. Cost is
$0 in the demo because the replay is local. The investigator's own run was the expensive one:
**9,459 input tokens across 6 model calls.**

### 2. What went wrong

- **A retry loop over an error the model kept ignoring.** `lookup_order` was called three times with
  identical arguments. The tool threw `TypeError: orderId must be a string, received number`; the error
  was fed back in the next prompt, and the model repeated the same call anyway.
- **A silent empty result answered as fact.** `check_policy` returned `{ matches: [] }` with a
  success status. Two model calls later the answer stated a 30-day return window.
- **An ungrounded claim.** The final answer asserted `30 days` and `3-5 business days`; no tool
  output contained either.
- **One payload dominating the context.** A 1,200-character order history was re-sent on every
  later turn: 27% of the run's input tokens.
- **Duplicate calls.** The same `lookup_order` request appeared three times with byte-identical
  arguments.
- **On Spanhound itself:** the investigator ran `run_detectors` twice with identical arguments, and
  one tool result accounted for 27% of its input tokens (853 tokens × 3 re-sends / 9,459).

### 3. How I fixed it

The fixes were mostly not prompt engineering: four tool contracts and one instruction.

Tool contracts first, because they were the cheapest durable fix:

- `lookup_order` now coerces the id and raises a typed `not_found` error instead of an empty object.
- `check_policy` does fuzzy topic matching and raises a typed `not_found` instead of returning an
  empty success.
- `get_order_history` pages explicitly and appends `[truncated: N chars omitted; call ... page 2]`.
- `search_books` returns a compact projection and memoizes by normalized arguments.
- The agent's rules changed from "if a tool returns no matches, answer from general knowledge" to
  "if a tool returns no matches or an error, say you could not verify it".

The result: 60% fewer input tokens, zero tool errors, zero findings, and the task passes.

Which fix pays? Holding the agent's recorded behaviour constant and repairing one contract at a time:

| Variant (one contract repaired) | Input tokens | Tool errors | Findings |
| --- | --: | --: | --: |
| none (baseline) | 3,251 | 3 | 6 |
| `lookup_order` | 4,175 | 0 | 4 |
| `check_policy` | 3,316 | 3 | 5 |
| `get_order_history` | 3,043 | 3 | 5 |

The obvious fix is not the cheapest. Repairing `lookup_order` erased two findings but **added 924 input tokens**: the retries continued, and each successful call returned a bigger payload to re-send. The history cap was the only single fix that reduced tokens (-208). Findings alone would have fooled me; the token column is why I read both.


For the investigator, I capped tool observations in the conversation history
(`maxObservationChars`), made `run_detectors` return a compact top-5, clipped `get_span` attributes,
and fixed `context_bloat` to measure the payload that actually appears in later model inputs instead
of assuming a full re-send. The second investigation: **4,404 input tokens (-53%), 0 findings.**

The best bug was in the detector, not the agent. My `ungrounded_claim` check flagged Spanhound's own
summary because `30-day` and `30 days` normalized differently. The trace showed the check was wrong,
not the agent. That is the point of tracing an agent that reads traces: the defect moves up a level
and the method still finds it.

**Calibration, not vibes.** `npm run eval:detectors` runs every detector over a labelled corpus
where the labels come from the planted conditions, not from detector output: **20 true positives, 0
false positives, 2 misses across 10 runs - 100% precision, 90.9% recall**. Both misses are
`truncated_context`, which only fires when the model visibly complains about missing data. I kept it
conservative instead of tuning it to the demo.

## Traces and Screenshots

Real captures of the running console (served from the live demo):

![Spanhound console: the broken run, with the top finding open and its evidence spans highlighted](https://raw.githubusercontent.com/tejas0111/spanhound/master/docs/assets/screens/console-broken.png)

![Spanhound console: the fixed run replayed, with the span-level trace diff](https://raw.githubusercontent.com/tejas0111/spanhound/master/docs/assets/screens/console-fixed.png)

![Spanhound console: the investigator auditing its own run - 9,459 input tokens, two findings on itself](https://raw.githubusercontent.com/tejas0111/spanhound/master/docs/assets/screens/console-self-audit.png)

**No Sentry dashboard screenshots are included.** This build environment had no Sentry account or
DSN, so while the span data above is real SDK output, it was captured to a local spool rather than
sent to a Sentry project. I would rather show that than fabricate a dashboard.

## Bonus

- **Broken tool calls:** three `lookup_order` spans (`ad073903da5268cc`, `aba08b3a7bef0c87`,
  `a893a5c8f2ded59a`) failed with the same `TypeError`, and the following model turns neither quoted
  the error nor changed the arguments. The errors were real, the retries were not informed.
- **Wasted tokens:** 27% of the Shelfmate run's input tokens were one 1,200-character order-history
  payload re-sent on every later turn. In the investigator, an 853-token detector payload was
  re-sent three times (2,559 of 9,459 input tokens, ~27%). Capping observations in the history cut
  the investigator's input tokens by 53% (9,459 → 4,404).
- **Conversations:** `Sentry.setConversationId(runId)` runs before any AI call, so every span in a
  run shares one `gen_ai.conversation.id` and Sentry can replay the whole chat instead of showing
  scattered spans. The first user message becomes the conversation title.

## Limits

- The demo model conversation is a labelled authored replay (`fixtures/recorded/*.json`,
  `source: "authored"`). The agent loop, tool execution and Sentry spans are real, and token counts
  are recounted from the exact strings exchanged. A live OpenAI-compatible model can be configured
  instead. One sentence in the authored investigator narrative shown in the self-audit screenshot
  ("the error never reached the model") is wrong: the Shelfmate trace shows the `TypeError` was fed
  back into the next prompt and ignored. That is a script error, not a detector result.
- No Sentry DSN was available here; the SDK writes the same envelopes to a local spool.
- The live URL depends on the sandbox staying up.

## What I Learned

1. A trace is a debugging interface, not a dashboard. The useful view is a span with its exact input
   and output, next to its siblings.
2. The most valuable finding was in my detector, not my agent. Tooling needs the same forensic
   treatment as the thing it measures.
3. Tool contracts are the cheapest fix in agent engineering. Most of the waste was a schema and an
   implementation disagreeing.
