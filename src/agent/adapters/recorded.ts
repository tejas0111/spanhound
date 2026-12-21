import { readFileSync, writeFileSync } from "node:fs";
import { countTokens } from "gpt-tokenizer";
import type { ModelAdapter, ModelRequest, ModelResponse } from "../types.js";

export interface RecordedTurn {
  request?: {
    model?: string;
    messageCount?: number;
    toolNames?: string[];
  };
  response: ModelResponse;
}

export interface RecordedConversation {
  version: 1;
  agent: string;
  model: string;
  recordedAt: string;
  /** Where the conversation came from. `live` means a real endpoint. */
  source: "live" | "authored";
  endpoint?: string;
  turns: RecordedTurn[];
}

/**
 * Replays a recorded model conversation in order. The loop, tools and Sentry
 * spans still execute for real; only the model tokens are replayed.
 */
export class RecordedModel implements ModelAdapter {
  readonly id = "recorded";
  private index = 0;

  constructor(private readonly conversation: RecordedConversation) {}

  async chat(request: ModelRequest): Promise<ModelResponse> {
    const turn = this.conversation.turns[this.index];
    if (!turn) {
      throw new Error(
        `Recorded conversation exhausted after ${this.conversation.turns.length} turns. Re-record with a live model.`,
      );
    }
    this.index += 1;
    if (this.conversation.source === "authored") {
      // Authored replays do not invent usage: count the exact strings exchanged.
      const input = request.messages.map((message) => message.content).join("\n");
      return {
        ...turn.response,
        model: "authored-replay",
        usage: {
          inputTokens: countTokens(input),
          outputTokens: countTokens(turn.response.text),
        },
      };
    }
    return turn.response;
  }

  remaining(): number {
    return this.conversation.turns.length - this.index;
  }
}

export function loadRecordedModel(path: string): RecordedModel {
  const raw = JSON.parse(readFileSync(path, "utf8")) as RecordedConversation;
  if (!Array.isArray(raw.turns)) throw new Error(`${path} is not a recorded conversation`);
  return new RecordedModel(raw);
}

/** Wraps a live adapter and records every exchange for deterministic replay. */
export class RecordingModel implements ModelAdapter {
  readonly turns: RecordedTurn[] = [];
  readonly endpoint?: string;

  constructor(
    private readonly inner: ModelAdapter,
    private readonly agent: string,
    private readonly model: string,
    endpoint?: string,
  ) {
    this.endpoint = endpoint;
  }

  get id(): string {
    return this.inner.id;
  }

  async chat(request: ModelRequest): Promise<ModelResponse> {
    const response = await this.inner.chat(request);
    this.turns.push({
      request: {
        model: request.model,
        messageCount: request.messages.length,
        toolNames: request.tools?.map((tool) => tool.name) ?? [],
      },
      response,
    });
    return response;
  }

  toConversation(source: "live" | "authored" = "live"): RecordedConversation {
    return {
      version: 1,
      agent: this.agent,
      model: this.model,
      recordedAt: new Date().toISOString(),
      source,
      ...(this.endpoint ? { endpoint: this.endpoint } : {}),
      turns: this.turns,
    };
  }

  save(path: string, source: "live" | "authored" = "live"): void {
    writeFileSync(path, `${JSON.stringify(this.toConversation(source), null, 2)}\n`);
  }
}
