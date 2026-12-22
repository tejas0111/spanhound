import { describe, expect, it } from "vitest";
import { ALL_BUGS, NO_BUGS, bugsForMode, createShelfmateTools } from "../../src/patient/tools.js";

const tool = (mode: "buggy" | "fixed", name: string) => {
  const found = createShelfmateTools({ mode }).find((t) => t.name === name);
  if (!found) throw new Error(`missing tool ${name}`);
  return found;
};

describe("Shelfmate tools", () => {
  it("lookup_order has a schema/implementation mismatch in buggy mode", async () => {
    await expect(tool("buggy", "lookup_order").execute({ orderId: 1042 })).rejects.toThrow(
      "orderId must be a string",
    );
  });

  it("lookup_order coerces the id after the fix", async () => {
    const result = (await tool("fixed", "lookup_order").execute({ orderId: 1042 })) as {
      ok: boolean;
      order: { id: string };
    };
    expect(result.ok).toBe(true);
    expect(result.order.id).toBe("1042");
  });

  it("check_policy silently returns no matches for a near-miss topic in buggy mode", async () => {
    const result = await tool("buggy", "check_policy").execute({ topic: "return policy" });
    expect(result).toEqual({ matches: [] });
  });

  it("check_policy finds the returns policy after the fix", async () => {
    const result = (await tool("fixed", "check_policy").execute({ topic: "return policy" })) as {
      matches: Array<{ topic: string }>;
    };
    expect(result.matches[0]?.topic).toBe("returns");
  });

  it("check_policy raises a typed error for an unknown topic after the fix", async () => {
    await expect(tool("fixed", "check_policy").execute({ topic: "teleportation" })).rejects.toThrow(
      "No policy matched",
    );
  });

  it("get_order_history cuts silently in buggy mode and pages explicitly after the fix", async () => {
    const buggy = (await tool("buggy", "get_order_history").execute({ customerId: "C-7" })) as string;
    expect(buggy).toHaveLength(1200);
    expect(buggy).not.toMatch(/truncated/i);

    const fixed = (await tool("fixed", "get_order_history").execute({
      customerId: "C-7",
      page: 1,
    })) as { text: string; totalPages: number };
    expect(fixed.text).toMatch(/\[truncated: \d+ chars omitted; call get_order_history with page 2\]/);
    expect(fixed.totalPages).toBeGreaterThan(1);
  });

  it("maps modes to bug sets", () => {
    expect(bugsForMode("buggy")).toEqual(ALL_BUGS);
    expect(bugsForMode("fixed")).toEqual(NO_BUGS);
  });

  it("can repair one contract without repairing the others", async () => {
    const tools = createShelfmateTools({ bugs: { ...ALL_BUGS, lookupOrder: false } });
    const lookup = tools.find((t) => t.name === "lookup_order")!;
    const policy = tools.find((t) => t.name === "check_policy")!;
    await expect(lookup.execute({ orderId: 1042 })).resolves.toMatchObject({ ok: true });
    await expect(policy.execute({ topic: "return policy" })).resolves.toEqual({ matches: [] });
  });

  it("search_books returns compact, cached results after the fix", async () => {
    const buggy = (await tool("buggy", "search_books").execute({ query: "dune" })) as Array<{
      description?: string;
    }>;
    expect(buggy[0]?.description).toBeTruthy();

    const fixedTool = tool("fixed", "search_books");
    const first = (await fixedTool.execute({ query: "dune" })) as { books: unknown[] };
    const second = (await fixedTool.execute({ query: "dune" })) as { cached?: boolean };
    expect(first.books).toHaveLength(1);
    expect(second.cached).toBe(true);
  });
});
