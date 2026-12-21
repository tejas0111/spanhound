# Self-critique before building

Five most likely reasons a judge would score this low, and the design response.

| # | Risk | Why a judge would care | Design response |
|---|------|------------------------|-----------------|
| 1 | "Another agent anecdote." The field is full of one-off tracing stories. | Originality is 1/3 of the score. | Ship a reusable analyzer, not a single run: any trace in, ranked findings out. The demo is the product, the patient is just the specimen. |
| 2 | "Sentry is decorative." A logo and one screenshot won't count. | Judging criterion #1. | Sentry's `gen_ai.*` span schema is the data model. The investigator is manually instrumented per Sentry's own manual-instrumentation guide, sets a conversation ID, and analyzes Sentry-shaped spans. The post shows the exact attribute code. |
| 3 | "There is no real bug and no real fix." | The prompt explicitly asks what went wrong and how it was fixed. | A patient agent with four planted, deterministic tool-contract bugs, each detectable in spans. Fix set is applied and replayed; before/after is measured, not narrated. |
| 4 | "The demo is slides." | Demo impact. | The video records the real console: load run → analyze → click finding → see span evidence → apply fix → replay → diff. No mockups. |
| 5 | "I can't reproduce it." | Reproducibility and documentation. | One-command demo with bundled fixtures, `docker compose up`, tests, and a README quick start that does not need a Sentry account or an LLM key. |

## Additional risk: no Sentry account in the build environment

This sandbox has no Sentry DSN or credentials and no LLM API key. The code initializes the real
Sentry SDK and emits real GenAI span envelopes; without a DSN they are captured to a local spool
instead of sent. The submission draft states this plainly and includes the exact commands to
reproduce in a Sentry project once a DSN is available. We do not fabricate Sentry screenshots.
