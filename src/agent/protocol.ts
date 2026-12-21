import type { AgentTool } from "./loop.js";

export type ParsedAction =
  | { kind: "tool"; action: string; args: Record<string, unknown>; raw: string }
  | { kind: "final"; answer: string; raw: string }
  | { kind: "invalid"; reason: string; raw: string };

function tryParseObject(text: string): Record<string, unknown> | undefined {
  const candidates = [text.trim()];
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) candidates.push(fenced[1].trim());
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1));
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // try the next candidate
    }
  }
  return undefined;
}

/** Parse the agent's one-action-per-turn JSON reply, tolerating prose and fences. */
export function parseAction(text: string): ParsedAction {
  const obj = tryParseObject(text);
  if (!obj) return { kind: "invalid", reason: "reply was not a JSON object", raw: text };
  const action = typeof obj.action === "string" ? obj.action : undefined;
  if (!action) return { kind: "invalid", reason: "missing string field `action`", raw: text };
  if (action === "final") {
    const answer =
      typeof obj.answer === "string"
        ? obj.answer
        : typeof obj.content === "string"
          ? obj.content
          : "";
    if (!answer) return { kind: "invalid", reason: "final action without `answer`", raw: text };
    return { kind: "final", answer, raw: text };
  }
  const args =
    obj.args && typeof obj.args === "object" && !Array.isArray(obj.args)
      ? (obj.args as Record<string, unknown>)
      : obj.arguments && typeof obj.arguments === "object" && !Array.isArray(obj.arguments)
        ? (obj.arguments as Record<string, unknown>)
        : {};
  return { kind: "tool", action, args, raw: text };
}

export function toolsPrompt(tools: AgentTool[]): string {
  return tools
    .map((tool) => `- ${tool.name}(${tool.signature ?? "args"}): ${tool.description}`)
    .join("\n");
}

export function systemPrompt(opts: {
  persona: string;
  tools: AgentTool[];
  rules?: string[];
}): string {
  return [
    opts.persona,
    "",
    "You act in a loop. Every reply must be exactly one JSON object, nothing else:",
    '  {"action": "<tool_name>", "args": { ... }}  to call a tool',
    '  {"action": "final", "answer": "<your answer>"}  when you are done',
    "",
    "Available tools:",
    toolsPrompt(opts.tools),
    "",
    ...(opts.rules ?? []),
    "Rules:",
    "- One action per reply. No prose outside the JSON.",
    "- Only call tools from the list.",
    "- Use tool observations; never invent data you did not observe.",
    "- If a tool fails, either change the arguments or report the failure. Never repeat the identical failing call.",
  ].join("\n");
}
