# Architecture

Spanhound is a trace-forensics agent. It reads agent runs, produces evidence-linked findings, and
compares a buggy configuration with its fixed replay. This document covers the system, the flows,
and the data model.

## System

```mermaid
flowchart LR
  subgraph inputs[Trace sources]
    A[Sentry envelope / span JSON]
    B[OTel resourceSpans]
    C[Bare span arrays]
  end

  subgraph core[Spanhound core]
    P[Trace parser and run reconstructor]
    D[Detector engine]
    K[Ranker and report writer]
    DF[Trace differ]
  end

  subgraph agent[Investigator agent]
    L[Model adapter: recorded or OpenAI-compatible]
    T[Investigation tools]
  end

  subgraph out[Outputs]
    W[Web console]
    CLI[CLI and Markdown report]
    API[Hono API]
    M[Static GitHub Pages site]
  end

  A --> P
  B --> P
  C --> P
  P -->|RunGraph| D
  D -->|Findings + evidence| K
  D -->|Evidence| T
  agent --> T
  T -->|span slices| L
  L -->|next tool| T
  K --> DF
  K --> W
  K --> CLI
  K --> API
  K --> M

  subgraph telemetry[Telemetry]
    S1[Sentry SDK: investigator spans]
    S2[Sentry SDK: patient spans]
  end
  agent -.-> S1
  P -.-> S2
  S1 --> SP[spool or Sentry]
  S2 --> SP
```

## Flows

### Analyzing one trace

```mermaid
sequenceDiagram
  actor U as Engineer
  participant WEB as Console / CLI / API
  participant P as Parser
  participant G as RunGraph
  participant D as Detectors
  participant K as Ranking and report
  participant SE as Sentry SDK

  U->>WEB: trace JSON (bundled fixture or upload)
  WEB->>P: parseTrace(payload)
  P->>G: buildRunGraph(spans)
  WEB->>SE: spanhound.forensics span (HTTP API flow)
  G->>D: runDetectors(graph)
  D->>K: findings with span ids and quotes
  K->>SE: outcome attributes (findings, waste share)
  K-->>U: AnalysisReport (spans, findings, usage, comparison)
```

### Investigator self-audit

`runInvestigator(graph, model)` runs the traced agent loop with investigation tools
(`list_spans`, `get_span`, `token_rollup`, `find_repeats`, `tool_health`, `claim_support`,
`run_detectors`). The model chooses what to inspect and narrates the result; findings always come
from the detectors. `scripts/run-investigator.ts --variant broken|fixed` runs it over the frozen
Shelfmate trace and writes the trace to `fixtures/traces/spanhound-investigation-*.json`.

## API

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Liveness and whether `SENTRY_DSN` is configured |
| `GET /api/demo` | Bundled demo bundle: buggy/fixed Shelfmate runs, comparison, self-audit, second task |
| `GET /api/demo/:which` | One part of the bundle (`buggy`, `fixed`, `comparison`) |
| `POST /api/analyze` | Analyze an uploaded trace (`{ trace }`) and return an `AnalysisReport` |
| `POST /api/replay` | Return the bundled before/after comparison |
| `GET /api/runs` | List bundled runs |

The static GitHub Pages build bakes `demo.json` (the `GET /api/demo` payload) next to `index.html`
so the console works without a server. Trace import also works there: when the build detects a
static base (or the API probe fails), `analyzeTrace` lazy-loads the same parser, `RunGraph` builder,
detectors and ranking modules from `src/` and runs them in the browser. Only the agent loop's model
replay needs the local server.

## Data model

```mermaid
erDiagram
  RUN ||--o{ SPAN : contains
  RUN ||--o{ TURN : "groups into"
  SPAN ||--o| MODEL_CALL : "is a"
  SPAN ||--o| TOOL_CALL : "is a"
  TURN ||--o{ SPAN : "ordered spans"
  RUN ||--o{ FINDING : "produces"
  FINDING ||--o{ EVIDENCE : cites
  EVIDENCE }o--|| SPAN : points_at
  FINDING ||--o| FIX : proposes

  RUN { string id string patient string task string model int inputTokens int outputTokens float costMs }
  SPAN { string spanId string parentId string op string name datetime startMs datetime endMs json attributes }
  MODEL_CALL { int inputTokens int outputTokens string model string finishReason }
  TOOL_CALL { string tool string args json result bool isError float durationMs }
  TURN { int index string modelSpanId string toolSpanId }
  FINDING { string id string detector string severity int score string title string explanation }
  EVIDENCE { string spanId string quote string metric }
  FIX { string id string kind string summary string diff }
```

## Key decisions

- **Traces are the only input.** No logs, no source code. Everything a finding claims must be
  derivable from span attributes, and every finding carries the span IDs it came from.
- **Detectors are pure functions.** `RunGraph -> Finding[]`, no I/O, testable with fixtures.
  The model never invents a finding; it schedules detectors and narrates their evidence.
- **The model is replaceable.** `ModelAdapter` ships `recorded` (deterministic replay) and
  `openai-compatible` (any chat-completions endpoint) implementations.
- **The investigator is itself traced** with the same `gen_ai.*` schema it analyzes.
- **Comparison is the proof.** A finding without a measured before/after is a hypothesis; the demo
  replays the fixed configuration for the same task and diffs the two reports.
- **Telemetry never blocks the product.** With a DSN spans go to Sentry; without one they are
  written to the local spool, and the console and replay work in both modes.
