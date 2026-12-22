# Judge simulation scorecard

Latest panel: **three blind subagent judges (panel 5)**, 2026-12-22. They saw only the submission,
the repo, the live app, the video and the official criteria - never earlier scores or my reasoning.

| Criterion | Sentry engineer | Veteran judge | Skeptical user | Mean |
| --- | --: | --: | --: | --: |
| Meaningful use of Sentry Agent Tracing | 6 | 6 | 5 | **5.7** |
| Clarity of traces | 7 | 7 | 8 | **7.3** |
| Originality and creativity | 8 | 8 | 8 | **8.0** |
| Rank against competitors | upper-middle | upper-middle | middle | - |

Panel history (blind panels only): p2 `4.7 / 7.0 / 8.0` · p3 `4.7 / 7.0 / 7.3` ·
p4 `5.3 / 7.7 / 8.7` · p5 `5.7 / 7.3 / 8.0`. The swing between p4 and p5 is within panel noise;
meaningful use is trending up slowly and remains capped.

## Worst flaws (panel 5)

1. **No Sentry-ingested trace in the cloud and no Sentry dashboard screenshots.** Only local spool
   envelopes and the Sentry local dev-server log exist. Needs a Sentry DSN plus dashboard access.
2. **Two factual errors in the trace evidence** (both fixed after this panel):
   - The post said the model "never saw" the failed tool call. The fixture shows the error was in
     the model's prompt and the model repeated the identical call anyway.
   - The span excerpt was attributed to `spool/sentry-demo-buggy.json`; it actually comes from the
     frozen demo trace `fixtures/traces/shelfmate-damaged-return-buggy.json`.
3. **The patient conversations are authored replays**, and there is no public repo URL, so the
   performance claims and the code are not independently checkable.

## What was fixed in response

- Corrected the "never saw" claim in the post, the span annotation and the video narration (re-rendered).
- Corrected the spool attribution in the post.
- Earlier cycles: a11y audit fixes, trace diff, second patient task, calibration harness, fuzz test,
  public video hosting, number audit, self-audit in the console.

## Strategy note

The Sentry axis has been blocked in every cycle. The strategy is to make everything else
independently verifiable (clean clone, live checks, calibration, contrast audit, real Sentry local
server) and to keep the write-up honest. The remaining gap needs credentials
(`docs/CREDENTIALS-PLAN.md`), not more code.
