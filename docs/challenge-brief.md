# Challenge Brief — Sentry Agent Tracing Challenge

Source: <https://dev.to/challenges/sentry-2026-12-02> (fetched 2026-12-21) and the launch post
<https://dev.to/devteam/join-the-sentry-agent-tracing-challenge-3000-in-prizes-across-three-winners-45a4>

## Prompt

> Pick an AI agent, trace it with Sentry Agent Tracing, and write about what the traces showed.

The post must cover:

1. How the agent performs (latency, tokens, cost)
2. What went wrong
3. How you fixed it

## Hard requirements

- Agent traces must be sent to Sentry: **model calls, tool calls, and token usage**.
- The traces must be used to show how the agent is set up, how it performs, and how it was debugged.
- The post must include **traces and screenshots from Sentry** plus a brief write-up.
- The post must include a **demo**: a video or a working link.
- The post must use the submission template and the **#sentrychallenge** tag.
- One entry per participant. Teams of up to four allowed (one post per team).
- Participants must be 18+.
- Just naming Sentry or showing its logo does not count.

Per the official contest rules (checked 2026-12-22): judges verify use of Sentry Agent Tracing by
reviewing the traces and Sentry screenshots in the submission post together with its demo. Entry
period: Dec 9, 2026 9:00 AM PST to Dec 27, 2026 11:59 PM PST. One entry per participant.

## Judging criteria (verbatim)

1. Meaningful use of Sentry Agent Tracing
2. How clearly the traces are explained
3. Originality and creativity

## Prizes

Three winners, each: $1,000 USD, DEV++ membership, exclusive winner badge.

## Key dates

- Start: December 9, 2026
- **Submissions due: December 27, 2026, 11:59 PM PST**
- Winners announced: January 7, 2027

## Bonus angles explicitly called out

- Use Conversations
- Find broken tool calls
- Spot wasted tokens

## Submission template sections

`What I Built` · `Demo` · `Code` · `How I Traced My Agent with Sentry` · `What the Traces Showed`
(latency/tokens/cost · what went wrong · how I fixed it) · `Traces and Screenshots` · `Bonus`

## Assumptions made (documented, not invented criteria)

- The judging panel is made of DEV + Sentry humans reading the post; visual evidence of the Sentry
  AI Agents dashboards outweighs prose claims.
- A public repository is *not* required, but code and a working demo link are strongly rewarded.
- "Cost" can be shown as Sentry's estimated cost; for a local open-weight model this may be $0 while
  token counts remain real. We will not invent a dollar cost.
- Screenshots must come from Sentry itself. A locally rendered trace viewer is not a substitute,
  and will be labeled as local evidence only.
