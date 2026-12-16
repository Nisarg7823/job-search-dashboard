import { describe, expect, it } from "vitest";
import { runInBatches } from "@/lib/sync/batch";

describe("runInBatches", () => {
  it("processes items in chunks, waiting for each chunk before the next", async () => {
    const order: string[] = [];
    let inFlight = 0;
    let maxInFlight = 0;

    await runInBatches([1, 2, 3, 4, 5], 2, async (n) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 1));
      inFlight -= 1;
      order.push(`done:${n}`);
    });

    expect(maxInFlight).toBeLessThanOrEqual(2);
    expect(order).toHaveLength(5);
  });

  it("does nothing for an empty list", async () => {
    let calls = 0;
    await runInBatches([], 10, async () => {
      calls += 1;
    });
    expect(calls).toBe(0);
  });
});
