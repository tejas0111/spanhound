# 0002. Pure detectors

- Status: Accepted
- Date: 2026-12-21
- Deciders: Spanhound contributors

## Context

Asking a model "what went wrong?" is convenient but non-deterministic: the same trace can produce different stories, and a confident narrative can invent a root cause that the spans do not support. Spanhound needs findings that are reproducible, reviewable and cheap to test.

## Decision

Detectors are pure functions over the reconstructed graph. `Detector.run(graph)` in `src/detect/types.ts` returns `Finding[]` with no I/O, network or model calls. `src/detect/engine.ts` runs every detector and isolates failures so one bug cannot take down an analysis. Each finding cites span IDs and exact quoted payloads. The investigator agent may schedule detectors and narrate their evidence, but it does not author findings.

## Consequences

- Detectors are deterministic and unit-testable against small fixtures; the same trace always yields the same result.
- Running the engine is safe offline, in CI and inside a request.
- Detectors cannot interactively explore a trace. That is the investigator's job, through explicit tools.
- Precision depends on heuristics and needs calibration against real traces; new detectors require noise checks on the healthy demo run.
