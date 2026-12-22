# Judge simulation scorecard

Latest panel: **three blind subagent judges (panel 4)**, 2026-12-22. They saw only the submission,
the repo, the live app, the video and the official criteria - never earlier scores or my reasoning.

| Criterion | Sentry engineer | Veteran judge | Skeptical user | Mean |
| --- | --: | --: | --: | --: |
| Meaningful use of Sentry Agent Tracing | 6 | 4 | 6 | **5.3** |
| Clarity of traces | 7 | 8 | 8 | **7.7** |
| Originality and creativity | 8 | 9 | 9 | **8.7** |
| Rank against competitors | upper-middle | middle | upper-middle | - |

Panel history (blind panels only): panel 2 `4.7 / 7.0 / 8.0` · panel 3 `4.7 / 7.0 / 7.3` ·
panel 4 `5.3 / 7.7 / 8.7`. Clarity and originality moved up after the span-by-span walkthrough,
the Sentry local-server evidence and the docs pass; meaningful use stays capped.

## Shared worst flaws (panel 4)

1. **No Sentry-ingested trace in the cloud and no Sentry dashboard screenshots.** Only local spool
   envelopes and the Sentry local dev-server log exist. Needs a Sentry DSN plus dashboard access.
2. **The patient conversations are authored replays**, so latency and retry behavior are scripted
   even though the loop, tools and spans are real. Needs a live model endpoint.
3. **Not independently verifiable:** no public repository URL and an ephemeral sandbox URL.

## What was fixed in response

- Removed an internal-doc reference (`docs/PUBLISHING.md`) from the post.
- The span tree now reads "1 root + 11 child spans", resolving the apparent conflict with the local
  Sentry server's "11 spans" line.
- Earlier cycles: a11y audit fixes, trace diff, second patient task, calibration harness, fuzz test,
  public video hosting, number audit.

## Strategy note

The Sentry axis has been blocked for every cycle. The strategy changed from adding features to
strengthening verifiable evidence: Sentry's local dev server now ingests the spans, all numbers are
audited against their sources, and the remaining speculative material was cut. The final gap needs
credentials (`docs/CREDENTIALS-PLAN.md`), not more code.
