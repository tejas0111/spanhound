export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  /** Shared with the originating assistant tool_call part in Sentry transcripts. */
  id?: string;
  name?: string;
}

export interface ModelToolDef {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ModelRequest {
  model: string;
  messages: ChatMessage[];
  tools?: ModelToolDef[];
  temperature?: number;
  maxTokens?: number;
}

export interface ModelToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ModelResponse {
  text: string;
  toolCalls: ModelToolCall[];
  usage: {
    inputTokens: number;
    outputTokens: number;
    cachedInputTokens?: number;
    costUsd?: number;
  };
  finishReason?: string;
  model: string;
  id?: string;
}

export interface ModelAdapter {
  /** Short identifier recorded on every chat span. */
  id: string;
  chat(request: ModelRequest): Promise<ModelResponse>;
}
