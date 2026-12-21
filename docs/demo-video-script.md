# Demo video script

Target: 60-90 seconds. Structure: hook (5s), problem (15s), solution (30s), Sentry-powered
wow moment (20s), close (10s). Voice: calm, plain, no buzzwords.

## Voiceover lines

1. **hook** - "My agent finished. Every span was green. And the answer was still wrong."

2. **problem** - "Here's what the dashboard doesn't tell you. A tool failed three times in a row,
   and its error never reached the model. One huge tool result was re-sent on every turn. And the
   final answer cited a return window that no tool ever returned. Nothing crashed. Nothing turned
   red."

3. **solution** - "So I built Spanhound. It reads one agent run and rebuilds it: every model call,
   every tool call, every token. Then seven detectors go to work. Each finding cites the exact span
   and quotes the payload it blames. Not 'your agent is slow.' More like: three identical
   lookup_order calls, twenty-seven percent of the run re-sending one tool payload, and a policy
   lookup that came back empty while the answer said thirty days."

4. **sentry** - "Spanhound is traced with Sentry's agent tracing, using the same gen_ai schema it
   analyzes. So its own investigation shows up in the AI Agents dashboard: model calls, tool calls,
   token usage, one conversation. And when the fixed run replays, the before and after are two traces
   you can put side by side. Three thousand two hundred and fifty-one input tokens became one
   thousand two hundred and ninety-two. Five findings became zero. The task failed, then it passed."

5. **close** - "Spanhound. Bring a trace, leave with a diagnosis. Open source, and the demo is live."

## On-screen captions (short, independent of the VO)

- "HTTP 200. Wrong answer."
- "3 retries · same arguments · error ignored"
- "27% of input tokens: one payload, re-sent"
- "The answer says 30 days. No tool returned 30."
- "7 detectors · every finding cites span IDs"
- "Traced with Sentry gen_ai spans"
- "3,251 → 1,292 input tokens"
- "5 → 0 findings · FAIL → PASS"
- "Spanhound · bring a trace, leave with a diagnosis"
