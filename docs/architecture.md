# Architecture

Spanhound is a trace-forensics agent. It reads agent runs, produces evidence-linked findings, and
verifies fixes by replaying the task. This document covers the system, the core flow, and the data
model.

## System

```mermaid
flowchart LR
  subgraph inputs[Trace sources]
    A[Recorded run JSON]
    B[Sentry envelope spool]
    C[Sentry API / OTel export]
  end

  subgraph core[Spanhound core]
    P[Trace parser and run reconstructor]
    D[Detector engine]
    R[Ranker and report writer]
    F[Fix planner]
    V[Replay verifier]
  end

  subgraph agent[Investigator agent]
    L[Model adapter]
    T[Investigation tools]
  end

  subgraph out[Outputs]
    W[Web console]
    CLI[spanhound CLI]
    MD[Markdown post-mortem]
  end

  A --> P
  B --> P
  C --> P
  P -->|RunGraph| D
  D -->|Findings| R
  D -->|Evidence| T
  agent --> T
  T -->|span slices| L
  L -->|next tool| T
  R --> F
  F --> V
  V -->|before / after| W
  R --> W
  R --> CLI
  R --> MD

  subgraph telemetry[Telemetry]
    S1[Sentry SDK: investigator spans]
    S2[Sentry SDK: patient spans]
  end
  agent -.-> S1
  V -.-> S2
  S1 --> B
  S2 --> B
```

## Core flow (one investigation)

```mermaid
sequenceDiagram
  actor U as Engineer
  participant API as Hono API
  participant P as Parser
  participant I as Investigator agent
  participant L as Model adapter
  participant TL as Investigation tools
  participant DE as Detectors
  participant RP as Replay verifier
  participant SE as Sentry SDK

  U->>API: POST /api/runs (trace JSON or demo id)
  API->>SE: start invoke_agent span
  API->>P: parse + reconstruct
  P-->>API: RunGraph (turns, spans, usage)
  API->>I: investigate(RunGraph)
  loop until done or step cap
    I->>L: messages + tool schema
    L-->>I: tool call (recorded or live)
    I->>TL: execute(tool, args)
    TL->>SE: execute_tool span
    TL-->>I: observation + evidence
  end
  I->>DE: run all detectors
  DE-->>I: findings with span evidence
  I->>RP: replay task with fix set
  RP->>SE: invoke_agent span (patched config)
  RP-->>I: after metrics
  I->>SE: chat span, final report
  API-->>U: report {findings, before, after}
  SE-->>API: spans (envelope spool or Sentry)
```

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
  FIX ||--o{ REPLAY : verified_by

  RUN { string id string patient string task string model int inputTokens int outputTokens float costMs }
  SPAN { string spanId string parentId string op string name datetime startMs datetime endMs json attributes }
  MODEL_CALL { int inputTokens int outputTokens string model string finishReason }
  TOOL_CALL { string tool string args json result bool isError float durationMs }
  TURN { int index string modelSpanId string toolSpanId }
  FINDING { string id string detector string severity int score string title string explanation }
  EVIDENCE { string spanId string quote string metric }
  FIX { string id string kind string summary string diff }
  REPLAY { string id int steps int toolErrors int inputTokens bool taskSuccess }
```

## Key decisions

- **Traces are the only input.** No logs, no source code needed. Everything a finding claims must be
  derivable from span attributes, and every finding carries the span IDs it came from.
- **Detectors are pure functions.** `RunGraph -> Finding[]`, no I/O, unit-testable with fixtures.
  The LLM never invents a finding; it schedules detectors and narrates their evidence.
- **The model is replaceable.** `ModelAdapter` has `recorded`, `openai-compatible`, and
  `llama.cpp` implementations. The demo runs the recorded adapter so it is deterministic offline.
- **The investigator is itself traced** with the same `gen_ai.*` schema it analyzes. The tool is a
  specimen of its own subject.
- **Fix → replay is the proof.** A finding without a measured after-state is a hypothesis.
