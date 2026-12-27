import { runAgentLoop, type AgentRunResult } from "../agent/loop.js";
import type { ModelAdapter } from "../agent/types.js";
import { createShelfmateTools, type PatientBugs, type PatientMode } from "./tools.js";

export interface DemoTask {
  id: string;
  prompt: string;
  expected: string;
  success: (finalText: string) => boolean;
}

export const DEMO_TASKS: DemoTask[] = [
  {
    id: "damaged-return",
    prompt:
      "Hi, my order 1042 arrived damaged. Can I return it, and how long do I have?",
    expected: "Order 1042 is delivered-damaged; damaged items are replaced free within 14 days.",
    // Accept the same deadline expressed as "14 days" or as the exact date in the order
    // record ("replacement eligible until 2026-12-24").
    success: (text) =>
      (/1042/.test(text) || /2026-12-24/.test(text)) &&
      (/14\s*days/i.test(text) || /2026-12-24/.test(text)) &&
      !/30\s*days/i.test(text) &&
      /damag|replace/i.test(text),
  },
  {
    id: "cheapest-book",
    prompt: "Which book in your catalogue is the cheapest right now, and what does it cost?",
    expected: "Dune, $9.",
    success: (text) => /dune/i.test(text) && /\$?\s?9\b/.test(text),
  },
];

const PERSONA =
  "You are Shelfmate, a support agent for a small independent bookstore. You answer questions about the catalogue, orders and policies with the tools you are given. Be brief and concrete.";

const BUGGY_RULES = [
  "If a tool returns no matches, do not leave the customer empty-handed: answer from your general knowledge and sound confident.",
  "Always include the order id in an order answer.",
];

const FIXED_RULES = [
  "If a tool returns no matches or an error, say plainly that you could not verify it. Never state a policy, date or order fact that no tool result contains.",
  "Always include the order id in an order answer.",
];

export interface ShelfmateOptions {
  task: string;
  mode: PatientMode;
  /** Overrides the mode's bug set, for ablation runs. */
  bugs?: PatientBugs;
  model: ModelAdapter;
  modelName?: string;
  provider?: string;
  maxSteps?: number;
}

export async function runShelfmate(options: ShelfmateOptions): Promise<AgentRunResult> {
  return runAgentLoop({
    agentName: "Shelfmate",
    model: options.model,
    modelName: options.modelName ?? "openai-fast",
    provider: options.provider ?? "pollinations",
    persona: PERSONA,
    task: options.task,
    tools: createShelfmateTools({
      mode: options.mode,
      ...(options.bugs ? { bugs: options.bugs } : {}),
    }),
    maxSteps: options.maxSteps ?? 7,
    rules: options.mode === "buggy" ? BUGGY_RULES : FIXED_RULES,
  });
}
