# Judge simulation scorecard

Latest panel: **three blind subagent judges (panel 3)**, 2026-12-22. They saw only the submission,
the repo, the live app, the video and the official criteria - never earlier scores or my reasoning.

| Criterion | Sentry engineer | Veteran judge | Skeptical user | Mean |
| --- | --: | --: | --: | --: |
| Meaningful use of Sentry Agent Tracing | 4 | 5 | 5 | **4.7** |
| Clarity of traces | 7 | 7 | 7 | **7.0** |
| Originality and creativity | 8 | 7 | 7 | **7.3** |
| Rank against competitors | middle | middle | middle | - |

Panel history: panel 1 (self-assessment) 7.3 / 8.3 / 8.7 · panel 2 (blind) 4.7 / 7.0 / 8.0 ·
panel 3 (blind) 4.7 / 7.0 / 7.3. The blind panels agree: the concept scores well, the Sentry evidence
caps the entry.

## Shared worst flaws (all three judges of panel 3)

1. **No Sentry-delivered traces, no Sentry screenshots.** The code emits real `gen_ai` spans, but
   nothing reached a Sentry project, so the one hard requirement is unproven.
2. **The demo agent is an authored replay.** The loop, tools and spans are real; the model turns are
   not. Latency is therefore not meaningful.
3. **No public code, and every artifact is on an ephemeral sandbox URL.** A judge cannot verify the
   code or the demo once the box stops.

## What was fixed in response

- Before/after prose replaced with a compact table; the speculative Sentry view table was removed
  (the capture checklist lives in `docs/submission/PUBLISHING.md`). Post is 1,900 words.
- Earlier cycles: second patient task, calibration harness, fuzz test, WCAG audit, trace diff,
  import e2e, public video hosting.

## Strategy note (no score gain in 10 cycles)

Blind-panel scores have been flat for three panels because the ceiling is the missing Sentry
evidence, not prose. Strategy change: stop adding material; cut speculative content, keep the
template structure judges expect, and lead with concrete, verifiable evidence in every section.
The remaining gap cannot be closed without a Sentry DSN/account, an LLM endpoint, and a public
repository.
