# Judge simulation scorecard

Latest panel: **three blind subagent judges**, 2026-12-22. They saw only the submission, the repo,
the live app, the video and the official criteria - never earlier scores or my reasoning.

| Criterion | Sentry engineer | Veteran judge | Skeptical user | Mean |
| --- | --: | --: | --: | --: |
| Meaningful use of Sentry Agent Tracing | 4 | 5 | 5 | **4.7** |
| Clarity of traces | 7 | 7 | 7 | **7.0** |
| Originality and creativity | 8 | 8 | 8 | **8.0** |
| Rank against competitors | upper-middle | middle | upper-middle | - |

## Shared worst flaws (all three judges)

1. **No Sentry-delivered traces, no Sentry screenshots.** The code emits real `gen_ai` spans, but
   nothing reached a Sentry project, so the one hard requirement is unproven.
2. **The demo agent is an authored replay.** The loop, tools and spans are real; the model turns are
   not. Latency is therefore not meaningful.
3. **Not publishable as-is.** `published: false`, a placeholder Code section, and the live/video URLs
   depend on the sandbox.

## What was fixed in response (this cycle)

- Publishing checklist and the TODO comments moved out of the post into `PUBLISHING.md`; the draft
  now reads as a finished post with zero HTML comments.
- Embedded screenshots served from the live site as absolute URLs (they render on dev.to).
- Video served from the live site and linked absolutely; stale caption and test counts corrected.
- Added an e2e test for importing an arbitrary trace through the console (not just bundled fixtures).
- Added a second patient task, a detector calibration harness (100% precision, 91.7% recall over 7
  labelled runs), a seeded fuzz test (1,500 traces), and a WCAG contrast audit (14/14 AA).

## Remaining (credential-blocked)

- Sentry ingestion and dashboard captures: needs a Sentry DSN/account.
- A live model run: needs an LLM endpoint/key.
- A public repo URL: `GITHUB_TOKEN` is unset.

These three cannot be closed from inside this environment. `PUBLISHING.md` lists the exact steps.
