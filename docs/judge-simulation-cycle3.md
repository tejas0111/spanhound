# Judge simulation · cycle 3 (fresh blind judges)

Three subagents judged the submission with only the materials and the official criteria. They were
told not to read prior scores, PROGRESS or research notes.

| Criterion | Sentry engineer | Veteran judge | Skeptical user | Mean |
| --- | --: | --: | --: | --: |
| Meaningful use of Sentry Agent Tracing | 5 | 4 | 5 | **4.7** |
| Clarity of traces | 6 | 6 | 7 | **6.3** |
| Originality and creativity | 8 | 8 | 8 | **8.0** |
| Rank against competitors | middle | bottom | middle | - |

## Biggest objection per judge

- **Sentry engineer:** "It fails the core Sentry requirement - traces never left the machine, there
  are no Sentry screenshots, and the AI Spans tree is invented formatting."
- **Veteran judge:** "No Sentry-delivered traces or screenshots, an authored replay instead of a
  live agent, and the submission is not publishable as-is (relative video links, placeholder repo)."
- **Skeptical user:** "The agent is a puppet: both runs are hand-written fixtures, so the self-audit
  is choreographed rather than observed."

## Fixes applied after these reports

- Hosted the demo video on the live site (`/demo/spanhound-demo.mp4`, verified `200 video/mp4`) and
  pointed the post at absolute URLs. The landing page's video element now has a real source.
- Corrected the stale test count (59 → 63) everywhere, and the video caption `5 to 0 findings` →
  `6 to 0 findings`.
- Relabelled the span tree as reconstructed rather than implying it is a Sentry capture.
- Added a detector calibration harness (100% precision, 88.9% recall on 5 labelled runs).

## Flaws that cannot be fixed in this environment

1. **No Sentry ingestion or dashboard screenshots** - no Sentry DSN/account.
2. **Authored replay instead of a live model** - no LLM endpoint/key.
3. **No public repo URL** - `GITHUB_TOKEN` is unset.

These are the same blockers reported in every cycle. They require user-provided credentials.
