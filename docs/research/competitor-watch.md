# Competitor watch

Running notes on the strongest entries in `#sentrychallenge`. Source links, no speculation about
results.

## 2026-12-22 · "I traced 200 agent runs with Sentry..." (facundo_oyola)

Link: <https://dev.to/facundo_oyola/i-traced-200-agent-runs-with-sentry-the-traces-showed-the-agent-lying-50-times-14lg>

What they did well:
- **Scale with structure:** 200 executions, 4 injected fault classes, 50 runs each. A count no
  one-off anecdote can match.
- **A thesis in one line:** the tool's return value is a claim about the request; the verification
  verdict is a claim about the world.
- **Real telemetry:** Sentry screenshots of trace waterfalls and a span detail panel, plus the AI
  Agents dashboard. Local 4B open-weight model on llama.cpp, cost $0, honest latency ranges.
- **Community depth:** 37 comments, with the author engaging on verification design.

Where it leaves room:
- The artifact is a verification layer, not a general trace-analysis tool.
- The "fix" is architectural reasoning; there is no measured after-state per finding.
- Cost is $0 (local), so the cost side is thin, like ours.

Implication for Spanhound: do not compete on run count. Compete on **reusable diagnosis** and
**measured before/after**, and be explicit about the demo's limits. Their screenshots are the bar we
cannot currently clear without a Sentry account.
