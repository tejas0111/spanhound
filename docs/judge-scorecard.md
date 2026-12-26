# Judge simulation scorecard

Latest panel: **three blind astra subagents (panel 9, `xingchiapi/gpt-6.3-astra`)**, 2026-12-26: 4.3 / 7.7 / 8.7, all ranked middle. Previous panel: three blind subagent judges (panel 8b), 2026-12-25. They saw only the submission,
the repo files, the demo assets and the official criteria - never earlier scores or my reasoning.

| Criterion | Sentry engineer | Veteran judge | Skeptical user | Mean |
| --- | --: | --: | --: | --: |
| Meaningful use of Sentry Agent Tracing | 6 | 5 | 4 | **5.0** |
| Clarity of traces | 8 | 9 | 7 | **8.0** |
| Originality and creativity | 8 | 8 | 8 | **8.0** |
| Rank against competitors | middle | middle | middle | middle |

Panel history (blind panels only): p2 `4.7 / 7.0 / 8.0` · p3 `4.7 / 7.0 / 7.3` ·
p4 `5.3 / 7.7 / 8.7` · p5 `5.7 / 7.3 / 8.0` · p6 `5.0 / 7.7 / 7.7` · p7 `4.3 / 7.0 / 7.3` ·
p8b `5.0 / 8.0 / 8.0`. Eight panels, one conclusion: about 5 for Sentry use, 8 for clarity
and originality.

## The decisive objection

The Sentry engineer scored 6/10 only because the instrumentation is thorough; all three judges
docked the same mandatory requirement: **agent traces sent to Sentry** plus **Sentry dashboard
screenshots**. The spans go to a local spool and Spotlight, not a Sentry project.

## Fixes from panel 8b (clarity and factual precision)

All three judges found factual contradictions; every one is now corrected in `devto-post.md`:
- `~40%` self-audit context waste → **30%** (`1,057 × 3 / 10,527`), matching the screenshot.
- "a real tool span from the local spool" → **frozen demo trace** (same SDK instrumentation,
  stable span IDs), removing the duplicate provenance note.
- Explicit `ignored_tool_error` label on finding 01.
- Code snippet replaced with the real `src/telemetry/spans.ts` shape (no `result.messages`).
- "In Sentry this lands under Explore → Agents" → documented attribute mapping, explicitly
  stating the rendered dashboard could not be verified here.
- `npm run sentry:local` described exactly as `@spotlightjs/spotlight`, Sentry's local envelope
  viewer, not a Sentry project.
- Honest note in Limits about the one inaccurate sentence in the authored investigator narrative
  shown in the self-audit screenshot ("the error never reached the model").

## Required to move the decisive axis

1. `SENTRY_DSN` **and** dashboard access (to capture AI Agents, AI Spans and Conversations).
2. An OpenAI-compatible model endpoint (to replace the authored replay with a live run).
3. `GITHUB_TOKEN` - **done**: https://github.com/tejas0111/spanhound is public, CI green.

Exact steps: `docs/CREDENTIALS-PLAN.md`.
