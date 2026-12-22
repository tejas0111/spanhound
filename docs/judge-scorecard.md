# Judge simulation scorecard

Latest panel: **three blind subagent judges (panel 6)**, 2026-12-22. They saw only the submission,
the repo, the live app, the video and the official criteria - never earlier scores or my reasoning.

| Criterion | Sentry engineer | Veteran judge | Skeptical user | Mean |
| --- | --: | --: | --: | --: |
| Meaningful use of Sentry Agent Tracing | 4 | 6 | 5 | **5.0** |
| Clarity of traces | 7 | 8 | 8 | **7.7** |
| Originality and creativity | 7 | 8 | 8 | **7.7** |
| Rank against competitors | middle | upper-middle | middle | - |

Panel history (blind panels only): p2 `4.7 / 7.0 / 8.0` · p3 `4.7 / 7.0 / 7.3` ·
p4 `5.3 / 7.7 / 8.7` · p5 `5.7 / 7.3 / 8.0` · p6 `5.0 / 7.7 / 7.7`. The variation between panels
is noise; the level is flat and capped.

## Worst flaws (panel 6)

1. **No Sentry-ingested trace in the cloud and no Sentry dashboard screenshots.** Only local spool
   envelopes and the Sentry local dev-server log exist. Needs a Sentry DSN plus dashboard access.
2. **The patient conversations are authored replays**, so latency and retry behavior are scripted
   even though the loop, tools and spans are real. Needs a live model endpoint.
3. **Not independently verifiable:** no public repository URL, an ephemeral sandbox URL, and a
   calibration corpus of 7 demo runs.

## What was fixed in response

- The post now says plainly that the investigator chooses what to inspect and explains it, while
  the detectors produce the findings, so the model cannot invent one.
- Earlier cycles: corrected two trace-evidence claims, a11y audit fixes, trace diff, second patient
  task, calibration harness, fuzz test, public video hosting, number audit, self-audit in the console.

## Strategy note

Six blind panels have converged on the same verdict. Further polish moves the scores by less than
the panel-to-panel noise; the next real gain requires Sentry cloud access, a model endpoint or a
public repository. The work that remains here is maintenance, not new evidence.
