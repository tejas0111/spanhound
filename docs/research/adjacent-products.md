# Adjacent products

Honest, high-level comparison from public product positioning (not hands-on trials of all of them).
We care about the gap each leaves for a trace-forensics tool.

| Product | Problem framing | UX / time to value | "Wow" moment | What's missing |
|---|---|---|---|---|
| **LangSmith** | Debug and evaluate LLM apps in the LangChain ecosystem | Add a key, wrap the client; minutes to first trace | Dataset + evaluator loop over a failing run | Vendor gravity toward LangChain; no automated forensic diagnosis of arbitrary trace formats |
| **Langfuse** | Open-source LLM observability | Self-host or cloud, SDK drop-in; quick | Prompt management tied to observed traces, session view | Dashboards, not conclusions: you still read the waterfall yourself |
| **Braintrust** | Eval-first development | Experiment logging; slower to a single live incident | Diffing scores across experiments | Backward-looking experiments; weak on "why did this one run burn 40k tokens" |
| **Arize Phoenix** | OTel-native AI observability | OpenTelemetry setup; moderate | Span tree + evals on the same data model | Developer-tool feel; little opinionated diagnosis or remediation |
| **Helicone** | Proxy-based LLM logging and cost | One base-URL change; very fast | Cost and cache metrics appear with no code change | Shallow spans; no tool-call semantics, no agent-level graph |
| **W&B Weave** | Tracing + evaluation for ML teams | SDK wrap; quick | Lineage from prompt to eval to model version | Optimized for model builders, not on-call agent debugging |
| **AgentOps** | Agent session replay, cost, errors | SDK setup; quick | Session replay with cost per step | Still dashboard-centric; no evidence-linked post-mortem or fix proof |
| **Sentry AI Agents** | Error-native agent observability in a broader app-monitoring product | Existing Sentry SDK; very fast if you already use Sentry | One trace next to the HTTP/DB spans that caused it, Conversations view | Tells you what happened, not what's *wrong*: no automated pathology detection, no fix plan, no replay to prove it |

## The gap

The market has excellent **recorders** (traces, cost, replay) and decent **evaluators**
(datasets, scores). What's thin is the **forensic analyst**: something that reads a trace like a
senior engineer would, ranks the pathologies, points at the exact span and payload, and then proves a
proposed fix by replaying the same task. That is the gap Spanhound occupies, and it is why Sentry's
trace-first data model is the right substrate rather than a competitor.
