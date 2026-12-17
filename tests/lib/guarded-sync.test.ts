import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OAuth2Client } from "google-auth-library";

const runSyncMock = vi.fn();
vi.mock("@/lib/sync/run", () => ({ runSync: (...args: unknown[]) => runSyncMock(...args) }));

const clearJobsCacheMock = vi.fn();
vi.mock("@/lib/jobs/cache", () => ({ clearJobsCache: () => clearJobsCacheMock() }));
const clearSentCacheMock = vi.fn();
vi.mock("@/lib/sync/sent", () => ({ clearSentCache: () => clearSentCacheMock() }));

const auth = {} as OAuth2Client;
const summary = { examined: 3 };

describe("runSyncGuarded", () => {
  beforeEach(() => {
    runSyncMock.mockReset();
    clearJobsCacheMock.mockReset();
    clearSentCacheMock.mockReset();
  });

  it("runs once when called twice at the same time, and both callers get the result", async () => {
    let finish!: (v: unknown) => void;
    runSyncMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));

    const { runSyncGuarded } = await import("@/lib/sync/guarded");
    const a = runSyncGuarded(auth);
    const b = runSyncGuarded(auth);
    finish(summary);

    expect(await a).toBe(summary);
    expect(await b).toBe(summary);
    expect(runSyncMock).toHaveBeenCalledTimes(1);
  });

  it("clears the jobs and sent caches after a successful run", async () => {
    runSyncMock.mockResolvedValue(summary);
    const { runSyncGuarded } = await import("@/lib/sync/guarded");
    await runSyncGuarded(auth);
    expect(clearJobsCacheMock).toHaveBeenCalledTimes(1);
    expect(clearSentCacheMock).toHaveBeenCalledTimes(1);
  });

  it("allows a new run after the previous one failed", async () => {
    runSyncMock.mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce(summary);
    const { runSyncGuarded } = await import("@/lib/sync/guarded");
    await expect(runSyncGuarded(auth)).rejects.toThrow("boom");
    await expect(runSyncGuarded(auth)).resolves.toBe(summary);
  });
});
