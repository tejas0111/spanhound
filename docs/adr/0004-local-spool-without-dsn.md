# 0004. Local spool when there is no DSN

- Status: Accepted
- Date: 2026-12-21
- Deciders: Spanhound contributors

## Context

The build environment had no Sentry DSN or account, yet the instrumentation path - not a mock of it - still had to be exercised and inspected. Developers also want offline runs. The span code should be identical whether or not a real project is configured.

## Decision

Always initialize the real Sentry SDK in `src/telemetry/sentry.ts`. With a DSN, use the normal transport and send to Sentry. Without one, initialize with a placeholder `.invalid` DSN and a file transport that captures the same envelope items; on flush, write them to `spool/<runId>.json`. `initTelemetry` reports the mode (`sentry`, `spool` or `off`), and tests that do not care can disable it.

## Consequences

- The demo runs offline and the captured spans are inspectable JSON that the trace parser can read back.
- The spool is not a Sentry backend: no UI, retention, alerting or cross-run search. Dashboard screenshots require a real account.
- Spool files contain full prompts and tool payloads. They are gitignored but remain sensitive plaintext.
- The placeholder DSN must never be mistaken for a real project, and the two modes must be tested for parity.
