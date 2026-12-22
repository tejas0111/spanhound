# Judge simulation · cycle 2 (2026-12-22)

Three personas score the current submission 1-10. Criteria from the brief, plus code quality,
documentation and reproducibility. Each persona gives their single biggest objection.

## Sponsor engineer (works on Sentry AI Agents)

| Criterion | Score | Why |
| --- | --: | --- |
| Meaningful use of Agent Tracing | 8 | Exact `gen_ai.*` schema: `invoke_agent` root, sibling `chat`/`execute_tool`, messages, token usage, conversation id, a custom `spanhound.forensics` span and error context. The investigator traces itself. |
| Clarity of traces | 8 | A real span JSON with IDs, and every finding cites spans. But the post explains findings more than the span tree. |
| Originality | 9 | An agent that forensics traces and audits itself. |
| Code quality | 9 | Strict TS, pure modules, 59 tests, e2e in a real browser. |
| Documentation | 9 | README, ADRs, architecture diagrams, docs site. |
| Reproducibility | 9 | Clean clone: install, typecheck, tests, build. |

**Biggest objection:** "I cannot verify any of this reached Sentry. There is no dashboard
screenshot and no project link, so I am judging the code, not the telemetry."

## Senior developer (has judged many hackathons)

| Criterion | Score | Why |
| --- | --: | --- |
| Meaningful use | 7 | The instrumentation is convincing, but the challenge says traces *must be sent to Sentry* and this demo was not. |
| Clarity of traces | 9 | Before/after with exact numbers, and a real bug found in the detector. |
| Originality | 9 | The recursion is memorable and the self-audit produced real fixes. |
| Code quality | 9 | |
| Documentation | 9 | |
| Reproducibility | 9 | |

**Biggest objection:** "The model conversation is a replay. I want to see a real model make the
decisions that produced this trace."

## Skeptical product person

| Criterion | Score | Why |
| --- | --: | --- |
| Meaningful use | 7 | Same missing evidence as above. |
| Clarity | 8 | Dense. The reader gets detectors before they get the user's problem. |
| Originality | 8 | "Analyze agent traces" is a known category; the recursion is the twist. |
| Code quality | 9 | |
| Documentation | 9 | |
| Reproducibility | 9 | |

**Biggest objection:** "Who is this for, and why would they use it twice? The value is clear in the
demo, but I am not sold that it is a product rather than a very good debugging session."

## Aggregate

| Criterion | Score | Trend |
| --- | --: | --- |
| Meaningful use of Sentry Agent Tracing | **7.3** | lowest |
| Clarity of traces | 8.3 | |
| Originality | 8.7 | |
| Code quality | 9.0 | |
| Documentation | 9.0 | |
| Reproducibility | 9.0 | |

## Priority

1. **Meaningful use (7.3)** - cannot be fixed without a Sentry DSN/account. The submission draft and
   `npm run sentry:demo` are ready for the moment one exists.
2. **Clarity (8.3)** - fixable now: add a short "how to read this trace" walk-through that goes from
   the span tree to a finding.
3. **Product framing** - the landing page and post should say who it is for and why twice (every
   release, not once), in one line.
4. Demo polish: the video should include the new trace diff.
