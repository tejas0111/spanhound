import { describe, expect, it } from "vitest";
import { DEMO_TASKS } from "../../src/patient/shelfmate.js";

const task = DEMO_TASKS.find((t) => t.id === "damaged-return")!;

describe("damaged-return success check", () => {
  it("accepts the authored fixed answer", () => {
    expect(
      task.success(
        "Order 1042 (DHL-99213-KL) was delivered damaged. Damaged items are replaced at no cost within 14 days of delivery; there is no need to send the damaged copy back.",
      ),
    ).toBe(true);
  });

  it("accepts the equivalent exact deadline date from the order record", () => {
    expect(
      task.success(
        "You have until 2026-12-24 to open a claim for the damaged order 1042. Please do not return the damaged copy.",
      ),
    ).toBe(true);
  });

  it("accepts a correct answer that omits the order id but states the exact date", () => {
    expect(
      task.success(
        "You have until 2026-12-24 to open a damage claim and receive a replacement. Do not return the damaged copy.",
      ),
    ).toBe(true);
  });

  it("still rejects the 30-day answer", () => {
    expect(
      task.success(
        "Order 1042 is running a little late, but don't worry: damaged books can be returned within 30 days of purchase.",
      ),
    ).toBe(false);
  });

  it("rejects an answer without any deadline", () => {
    expect(task.success("Order 1042 was damaged; open a claim from the order page.")).toBe(false);
  });
});
