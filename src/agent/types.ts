export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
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
  usage: { inputTokens: number; outputTokens: number; cachedInputTokens?: number };
  finishReason?: string;
  model: string;
  id?: string;
}

export interface ModelAdapter {
  /** Short identifier recorded on every chat span. */
  id: string;
  chat(request: ModelRequest): Promise<ModelResponse>;
}
