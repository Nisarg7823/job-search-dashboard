import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OAuth2Client } from "google-auth-library";
import { ADDED_HEADERS, REQUIRED_HEADERS } from "@/lib/jobs/parse";

vi.mock("@/lib/env", () => ({
  env: {
    sheetId: "sheet",
    sheetTab: "Jobs",
    sheetTabs: ["Jobs", "December", "November"],
    tzName: "Asia/Kolkata",
    followUpDays: 7,
    syncCron: "0 9 * * *",
    gmailLookbackDays: 120,
    myEmail: "me@example.com",
  },
  requireSheetId: () => "sheet",
}));

const readJobsSheetMock = vi.fn();
vi.mock("@/lib/google/sheets", () => ({
  readJobsSheet: (...args: unknown[]) => readJobsSheetMock(...args),
}));

const searchMessageIdsMock = vi.fn();
const getMessageMock = vi.fn();
const getThreadMessagesMock = vi.fn();
vi.mock("@/lib/google/gmail", () => ({
  getMyEmail: () => Promise.resolve("me@example.com"),
  searchMessageIds: (...args: unknown[]) => searchMessageIdsMock(...args),
  getMessage: (...args: unknown[]) => getMessageMock(...args),
  getThreadMessages: (...args: unknown[]) => getThreadMessagesMock(...args),
}));

const verifyAndWriteCellsMock = vi.fn();
vi.mock("@/lib/google/writer", () => ({
  verifyAndWriteCells: (...args: unknown[]) => verifyAndWriteCellsMock(...args),
}));
vi.mock("@/lib/log", () => ({ appendDiffLog: () => null }));
vi.mock("@/lib/sync/seen-cache", () => ({ loadSeenCache: () => new Map(), saveSeenCache: () => {} }));

const fakeAuth = {} as OAuth2Client;

const JOBS_HEADERS = [...REQUIRED_HEADERS, ...ADDED_HEADERS];
// December keeps the added columns first, so its column positions differ from Jobs.
const DEC_HEADERS = [...ADDED_HEADERS, ...REQUIRED_HEADERS];

function rowFor(headers: string[], values: Record<string, string>): string[] {
  return headers.map((h) => values[h] ?? "");
}

function fetched(over: Record<string, unknown>) {
  return {
    id: "m",
    threadId: "t",
    date: new Date("2026-12-10T00:00:00Z"),
    from: "me@example.com",
    to: [],
    headers: {},
    subject: "Hi",
    bodySnippet: "",
    ...over,
  };
}

describe("multi-tab read and sync", () => {
  beforeEach(() => {
    readJobsSheetMock.mockReset();
    searchMessageIdsMock.mockReset();
    getMessageMock.mockReset();
    getThreadMessagesMock.mockReset();
    verifyAndWriteCellsMock.mockReset();
  });

  it("getJobs reads every tab, tags each job with its tab, and skips divider rows", async () => {
    readJobsSheetMock.mockImplementation((_a: unknown, tab: string) => {
      if (tab === "Jobs") return Promise.resolve({ headerRow: JOBS_HEADERS, rows: [rowFor(JOBS_HEADERS, { Company: "A" })] });
      if (tab === "December") {
        const divider = DEC_HEADERS.map(() => "");
        divider[DEC_HEADERS.indexOf("#")] = "── Run date: 03-Dec-2026 ──";
        return Promise.resolve({ headerRow: DEC_HEADERS, rows: [divider, rowFor(DEC_HEADERS, { Company: "B" })] });
      }
      return Promise.resolve({ headerRow: ["not", "a", "jobs", "tab"], rows: [] });
    });

    const { getJobs, clearJobsCache } = await import("@/lib/jobs/cache");
    clearJobsCache();
    const { jobs, warnings } = await getJobs(fakeAuth, { fresh: true });

    expect(jobs.map((j) => [j.tab, j.company, j.rowIndex])).toEqual([
      ["Jobs", "A", 2],
      ["December", "B", 3],
    ]);
    expect(warnings.some((w) => w.includes("November"))).toBe(true);
  });

  it("runSync writes December cells to the December tab using that tab's own column positions", async () => {
    readJobsSheetMock.mockImplementation((_a: unknown, tab: string) => {
      if (tab === "Jobs") return Promise.resolve({ headerRow: JOBS_HEADERS, rows: [] });
      if (tab === "December") {
        return Promise.resolve({
          headerRow: DEC_HEADERS,
          rows: [rowFor(DEC_HEADERS, { Company: "Zec", "Contact Email": "hr@zec.com", Status: "Not applied" })],
        });
      }
      return Promise.resolve({ headerRow: ["x"], rows: [] });
    });
    searchMessageIdsMock.mockImplementation((_a: unknown, q: string) =>
      Promise.resolve(q.startsWith("in:sent") ? ["s1"] : []),
    );
    getMessageMock.mockResolvedValue(fetched({ id: "s1", threadId: "t1", to: ["hr@zec.com"] }));
    getThreadMessagesMock.mockResolvedValue([fetched({ id: "s1", threadId: "t1" })]);
    verifyAndWriteCellsMock.mockImplementation((_a: unknown, writes: unknown[]) =>
      Promise.resolve({ applied: writes, skipped: [] }),
    );

    const { runSync } = await import("@/lib/sync/run");
    const summary = await runSync(fakeAuth);

    expect(summary.emailedSet).toBe(1);
    const writes = verifyAndWriteCellsMock.mock.calls[0][1] as { tab: string; columnIndex: number; column: string; newValue: string }[];
    expect(writes.every((w) => w.tab === "December")).toBe(true);
    const emailedOn = writes.find((w) => w.column === "Emailed On");
    expect(emailedOn?.columnIndex).toBe(DEC_HEADERS.indexOf("Emailed On"));
    expect(emailedOn?.newValue).toBe("10-Dec-2026");
  });

  it("reports a non-primary tab that has not been migrated instead of aborting the whole sync", async () => {
    readJobsSheetMock.mockImplementation((_a: unknown, tab: string) => {
      if (tab === "Jobs") return Promise.resolve({ headerRow: JOBS_HEADERS, rows: [] });
      // December has the required columns but not the added ones yet.
      if (tab === "December") return Promise.resolve({ headerRow: [...REQUIRED_HEADERS], rows: [] });
      return Promise.resolve({ headerRow: ["x"], rows: [] });
    });
    verifyAndWriteCellsMock.mockResolvedValue({ applied: [], skipped: [] });

    const { runSync } = await import("@/lib/sync/run");
    const summary = await runSync(fakeAuth);

    expect(summary.errors.some((e) => e.includes("December") && e.includes("migrate"))).toBe(true);
  });
});
