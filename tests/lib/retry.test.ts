import { describe, expect, it, vi } from "vitest";
import { withBackoff } from "@/lib/google/retry";

function errorWithCode(code: number): Error {
  return Object.assign(new Error(`HTTP ${code}`), { code });
}

describe("withBackoff", () => {
  it("returns the result on the first try when it succeeds", async () => {
    const fn = vi.fn().mockResolvedValue("ok");
    await expect(withBackoff(fn, { baseDelayMs: 1 })).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries on 429 and 5xx, then succeeds", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(errorWithCode(429))
      .mockRejectedValueOnce(errorWithCode(503))
      .mockResolvedValue("ok");
    await expect(withBackoff(fn, { baseDelayMs: 1 })).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("does not retry a non-retryable error", async () => {
    const fn = vi.fn().mockRejectedValue(errorWithCode(400));
    await expect(withBackoff(fn, { baseDelayMs: 1 })).rejects.toThrow("HTTP 400");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("gives up after the retry limit", async () => {
    const fn = vi.fn().mockRejectedValue(errorWithCode(500));
    await expect(withBackoff(fn, { retries: 2, baseDelayMs: 1 })).rejects.toThrow("HTTP 500");
    expect(fn).toHaveBeenCalledTimes(3);
  });
});
