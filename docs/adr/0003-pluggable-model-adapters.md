# 0003. Pluggable model adapters

- Status: Accepted
- Date: 2026-12-21
- Deciders: Spanhound contributors

## Context

The demo must run offline and deterministically, but real investigations want a live model, and different users have different providers or local inference servers. The agent loop should not care which one is behind it.

## Decision

Define a small `ModelAdapter` interface in `src/agent/types.ts`: an `id` recorded on chat spans and `chat(request): Promise<ModelResponse>`. Adapters live in `src/agent/adapters`. `RecordedModel` replays a recorded conversation and recounts tokens from the exact exchanged strings when the source is `authored`. `OpenAICompatibleModel` speaks chat-completions to any compatible endpoint. `RecordingModel` wraps a live adapter and saves its turns for later replay. The loop and the `gen_ai.*` instrumentation depend only on the interface.

## Consequences

- The demo is reproducible and key-free; live and local models are configuration, not a fork.
- Recorded conversations can go stale when prompts or tools change, and must be re-recorded.
- Capabilities vary by endpoint (tool-call shape, usage fields, retries), so each adapter owns its own normalization.
- Token accounting for authored replays is exact for the strings sent, but is not the provider's billing count.
