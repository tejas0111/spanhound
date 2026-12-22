# Sentry AI Agents surface (research, cycle 2)

Source: <https://docs.sentry.io/product/agents/> (fetched 2026-12-22), plus the agent-tracing concepts page.

What Sentry exposes for agents, and how Spanhound maps to it:

| Sentry surface | What it shows | Spanhound's mapping |
| --- | --- | --- |
| **Explore → Agents → Conversations** | Messages and tool calls grouped by conversation ID, replayed as a transcript | Every run sets `Sentry.setConversationId(runId)`; the investigator and patient each get one conversation |
| **Traces** | End-to-end agent runs plus surrounding app work, latency and errors in context | `gen_ai.invoke_agent` root with sibling `gen_ai.chat` / `gen_ai.execute_tool` spans; the HTTP flow adds `spanhound.forensics` |
| **LLM Calls** | Individual model requests: prompts, tokens, cost, response performance | Chat spans carry `gen_ai.request.model`, `gen_ai.response.model`, `gen_ai.input.messages`, `gen_ai.output.messages`, `gen_ai.usage.*` |
| **Agents Dashboards** | Runs over time, duration, models, tokens, tool calls, estimated cost | Naming via `gen_ai.agent.name`; `tracesSampleRate: 1` for complete runs in the demo |
| **Model Costs** | Cost estimated from model identifiers and token totals | We pass raw model strings; the demo model is a replay, so no dollar cost is claimed |
| **Data Privacy** | Controls for recording prompts and outputs | No `sendDefaultPii`; inputs/outputs are explicit attributes, and `.env.example` documents `dataCollection.genAI` |

Implication for the write-up: name the three tabs (Conversations, Traces, LLM Calls) and the
dashboard widgets explicitly, because that is what the judges will look for when they check the
Sentry side of the submission.

## Sampling (cycle 2 addendum)

Source: <https://docs.sentry.io/product/agents/sampling/> (fetched 2026-12-22).

Sentry uses head-based sampling: the decision is made once at the root, and every `gen_ai.*` child
inherits it. A flat `tracesSampleRate` therefore drops whole agent runs, not just some spans.
Sentry's guidance is a `tracesSampler` that returns 1.0 for spans carrying
`gen_ai.operation.name` and for the HTTP routes that serve AI features, and inherits the parent
decision (or 0.2) otherwise.

Spanhound implements this as `agentTracesSampler` in `src/telemetry/sentry.ts`: the sampler is used
when a real DSN is configured, while the local spool keeps 100% so demo fixtures stay complete. It is
unit-tested as pure logic. This is a concrete, citable Sentry integration detail for the post.

## Model costs (cycle 3 addendum)

Source: <https://docs.sentry.io/product/agents/costs/> (fetched 2026-12-22).

- Sentry prices tokens by looking the model name up in models.dev / OpenRouter. Unknown models cost
  zero.
- The formula uses input, cached input, cache-write, output and reasoning tokens. Spanhound already
  records input/output totals and cache-read tokens when the provider reports them.
- Custom costs can be sent with `gen_ai.cost.total_tokens`.
- Consequence for the write-up: the replay model is unknown to the pricing database, so Sentry would
  estimate $0 - which is why the submission claims no dollar figure rather than inventing one. With a
  real model string the same spans would price automatically.
