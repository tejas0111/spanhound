# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 0.1.x | Yes |
| < 0.1 | No |

This is an early project. Only the latest 0.1.x release receives fixes, and security fixes may be shipped in a patch release without notice.

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

Use GitHub's private vulnerability reporting on this repository: **Security** tab -> **Report a vulnerability**. That opens a private advisory visible only to you and the maintainers.

If private reporting is unavailable, open a minimal public issue that says you have a security report and asks a maintainer to enable a private channel - without details, proof of concept, or affected data.

Include:

- affected version or commit,
- a description of the impact,
- reproduction steps or a minimal proof of concept,
- any relevant configuration (redacted),
- whether you want credit in the advisory.

We aim to acknowledge within 3 business days, agree on a disclosure timeline with you, and credit reporters unless they prefer otherwise. Please give us a chance to fix the issue before publishing details.

## Scope and known security-relevant design

Spanhound analyzes traces, which are full of sensitive text. Keep these properties in mind:

- **Traces contain prompts, tool arguments and tool results.** Treat any trace, recorded conversation or spool file as potentially sensitive. The local spool (`spool/<runId>.json`) contains the same span payloads that would be sent to Sentry. It is gitignored, but it is still plaintext on disk.
- **There is no authentication in the demo API.** It is meant for local development. Do not expose it publicly with real traces behind it without adding auth, TLS and a redaction layer.
- **No secrets belong in traces.** Do not put API keys, passwords, tokens or customer PII into prompts, tool arguments or tool results. If a tool must handle a secret, redact it before it reaches a span attribute.
- **`.env` is gitignored.** Only `.env.example` (empty values) is committed. If you believe a key was committed, rotate it immediately and report it.

## Telemetry and privacy (Sentry)

With `SENTRY_DSN` set, Spanhound sends spans and error events to Sentry through `@sentry/node`. The gen_ai spans include model messages, system instructions, tool definitions, tool arguments and tool results - potentially personal or confidential data.

Without a DSN, captured spans are written to the local spool (`spool/<runId>.json`) instead, so "no Sentry" does not mean "no data at rest".

If you send real traces, you are responsible for:

- reviewing and configuring Sentry's data-collection settings (for example disabling user information collection via the SDK's `dataCollection` options where supported),
- adding scrubbing in `beforeSend` / `beforeSendSpan` or at the Sentry organization level,
- choosing an appropriate data region and retention period,
- complying with the privacy rules that apply to your users' data.

In this repository, `initTelemetry` sets a demo user (`demo-user` / `spanhound-demo`) and a conversation ID derived from the run ID. The placeholder DSN used in spool mode points at a `.invalid` host and sends nothing over the network.

## Dependency and supply-chain notes

- Dependencies are pinned by the committed `package-lock.json`; CI installs with `npm ci`.
- The Docker image runs as the non-root `node` user.
- Report a suspected malicious or compromised dependency through the private channel above as well.
