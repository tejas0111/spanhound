# Judge simulation scorecard

Latest panel: **three blind subagent judges (panel 7)**, 2026-12-22. They saw only the submission,
the repo, the live app, the video and the official criteria - never earlier scores or my reasoning.

| Criterion | Sentry engineer | Veteran judge | Skeptical user | Mean |
| --- | --: | --: | --: | --: |
| Meaningful use of Sentry Agent Tracing | 5 | 3 | 5 | **4.3** |
| Clarity of traces | 8 | 7 | 6 | **7.0** |
| Originality and creativity | 8 | 7 | 7 | **7.3** |
| Rank against competitors | bottom | middle | upper-middle | - |

Panel history (blind panels only): p2 `4.7 / 7.0 / 8.0` · p3 `4.7 / 7.0 / 7.3` ·
p4 `5.3 / 7.7 / 8.7` · p5 `5.7 / 7.3 / 8.0` · p6 `5.0 / 7.7 / 7.7` · p7 `4.3 / 7.0 / 7.3`.
Six panels, one conclusion: about 5 for Sentry use, 7-8 for clarity and originality.

## The decisive objection

The Sentry engineer ranked the entry **bottom**, explaining that it was "the only submission I saw
that never sent a span to Sentry". The other judges said the same in softer terms. This is not a
writing or engineering problem and no further local change fixes it.

## What has already been done about everything else

- Real manual `gen_ai.*` instrumentation, conversation ids, a custom `spanhound.forensics` span,
  agent-aware sampling and error context.
- A Sentry local dev server ingesting the spans, plus a reproducible `npm run sentry:local`.
- Two patient tasks with measured before/after, calibration over 10 labelled runs (100% precision,
  90.9% recall), a fix ablation, 77 tests, WCAG-AA palette, Lighthouse accessibility and SEO at 100.
- An 84s captioned demo video, a live console, and a complete submission draft.

## Required to move the decisive axis

1. `SENTRY_DSN` **and** dashboard access (to capture AI Agents, AI Spans and Conversations).
2. An OpenAI-compatible model endpoint (to replace the authored replay with a live run).
3. `GITHUB_TOKEN` (to publish the repository).

Exact steps: `docs/CREDENTIALS-PLAN.md`.
