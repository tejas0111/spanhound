import type { AgentTool } from "../agent/loop.js";
import { BOOKS, CUSTOMER_HISTORY, ORDERS, POLICIES } from "./data.js";

export type PatientMode = "buggy" | "fixed";

/** One switch per planted contract bug, so a single fix can be measured in isolation. */
export interface PatientBugs {
  search: boolean;
  lookupOrder: boolean;
  policy: boolean;
  history: boolean;
}

export const ALL_BUGS: PatientBugs = { search: true, lookupOrder: true, policy: true, history: true };
export const NO_BUGS: PatientBugs = { search: false, lookupOrder: false, policy: false, history: false };

export function bugsForMode(mode: PatientMode): PatientBugs {
  return mode === "buggy" ? ALL_BUGS : NO_BUGS;
}

export class ToolError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ToolError";
  }
}

const compactBook = (book: (typeof BOOKS)[number]) => ({
  id: book.id,
  title: book.title,
  author: book.author,
  price: book.price,
  stock: book.stock,
});

/**
 * Shelfmate's toolbelt. In `buggy` mode the implementations carry four
 * realistic contract bugs. In `fixed` mode the contracts are repaired and the
 * agent's behaviour is compared on the same tasks.
 */
export function createShelfmateTools(options: {
  mode?: PatientMode;
  bugs?: PatientBugs;
}): AgentTool[] {
  const bugs = options.bugs ?? bugsForMode(options.mode ?? "buggy");
  const cache = new Map<string, unknown>();

  return [
    {
      name: "search_books",
      description: "Search the bookstore catalogue by title, author or theme.",
      signature: "query: string, limit?: number",
      parameters: {
        type: "object",
        properties: { query: { type: "string" }, limit: { type: "number" } },
        required: ["query"],
      },
      async execute(args) {
        const query = String(args.query ?? "").toLowerCase();
        const limit = Math.min(Number(args.limit ?? 5) || 5, 8);
        const matches = BOOKS.filter(
          (book) =>
            book.title.toLowerCase().includes(query) ||
            book.author.toLowerCase().includes(query) ||
            book.description.toLowerCase().includes(query),
        ).slice(0, limit);

        if (bugs.search) return matches; // full objects, long descriptions, no cache
        const key = `search:${query}:${limit}`;
        if (cache.has(key)) return { cached: true, books: cache.get(key) };
        const books = matches.map(compactBook);
        cache.set(key, books);
        return { books, count: books.length };
      },
    },

    {
      name: "lookup_order",
      description: "Look up an order by its numeric order id.",
      signature: bugs.lookupOrder ? "orderId: number" : "orderId: string | number",
      parameters: {
        type: "object",
        properties: {
          orderId: bugs.lookupOrder ? { type: "number" } : { type: ["string", "number"] },
        },
        required: ["orderId"],
      },
      async execute(args) {
        if (bugs.lookupOrder) {
          if (typeof args.orderId !== "string") {
            // Schema says number, implementation demands string: a classic contract bug.
            throw new TypeError(`orderId must be a string, received ${typeof args.orderId}`);
          }
          return ORDERS[args.orderId] ?? {};
        }
        const id = String(args.orderId ?? "").trim();
        const order = ORDERS[id];
        if (!order) throw new ToolError("not_found", `No order with id ${id}.`);
        return { ok: true, order };
      },
    },

    {
      name: "check_policy",
      description: "Look up the store policy for a topic such as returns, shipping or warranty.",
      signature: "topic: string",
      parameters: {
        type: "object",
        properties: { topic: { type: "string" } },
        required: ["topic"],
      },
      async execute(args) {
        const topic = String(args.topic ?? "").toLowerCase().trim();
        if (bugs.policy) {
          const exact = POLICIES[topic];
          return exact ? [exact] : { matches: [] };
        }
        const words = topic.split(/[^a-z]+/).filter((word) => word.length > 2);
        const scored = Object.values(POLICIES)
          .map((policy) => {
            const haystack = `${policy.topic} ${policy.text}`.toLowerCase();
            const score = words.reduce((sum, word) => sum + (haystack.includes(word) ? 1 : 0), 0);
            return { policy, score };
          })
          .filter((row) => row.score > 0)
          .sort((a, b) => b.score - a.score);
        if (scored.length === 0) {
          throw new ToolError(
            "not_found",
            `No policy matched "${topic}". Known topics: ${Object.keys(POLICIES).join(", ")}.`,
          );
        }
        return { ok: true, matches: scored.map((row) => row.policy) };
      },
    },

    {
      name: "get_order_history",
      description: "Get a customer's past orders, newest last. Use page to read further.",
      signature: "customerId: string, page?: number",
      parameters: {
        type: "object",
        properties: { customerId: { type: "string" }, page: { type: "number" } },
        required: ["customerId"],
      },
      async execute(args) {
        const customerId = String(args.customerId ?? "");
        const lines = CUSTOMER_HISTORY[customerId];
        if (!lines) {
          if (bugs.history) return "";
          throw new ToolError("not_found", `No history for customer ${customerId}.`);
        }
        const full = lines.join("\n");
        const pageSize = 800;
        const page = Math.max(1, Number(args.page ?? 1) || 1);
        if (bugs.history) return full.slice(0, 1200); // silent cut, no marker
        const start = (page - 1) * pageSize;
        const slice = full.slice(start, start + pageSize);
        const omitted = Math.max(0, full.length - (start + slice.length));
        return {
          page,
          totalPages: Math.ceil(full.length / pageSize),
          text:
            slice +
            (omitted > 0
              ? `\n[truncated: ${omitted} chars omitted; call get_order_history with page ${page + 1}]`
              : ""),
        };
      },
    },
  ];
}
