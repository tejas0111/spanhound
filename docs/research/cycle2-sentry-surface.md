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
