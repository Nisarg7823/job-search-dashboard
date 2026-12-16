import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OAuth2Client } from "google-auth-library";
import { REQUIRED_HEADERS, ADDED_HEADERS } from "@/lib/jobs/parse";

const readJobsSheetMock = vi.fn();
vi.mock("@/lib/google/sheets", () => ({
  readJobsSheet: (...args: unknown[]) => readJobsSheetMock(...args),
}));

const getMyEmailMock = vi.fn();
const searchMessageIdsMock = vi.fn();
const getMessageMock = vi.fn();
const getThreadMessagesMock = vi.fn();
vi.mock("@/lib/google/gmail", () => ({
  getMyEmail: (...args: unknown[]) => getMyEmailMock(...args),
  searchMessageIds: (...args: unknown[]) => searchMessageIdsMock(...args),
  getMessage: (...args: unknown[]) => getMessageMock(...args),
  getThreadMessages: (...args: unknown[]) => getThreadMessagesMock(...args),
}));

const verifyAndWriteCellsMock = vi.fn();
vi.mock("@/lib/google/writer", () => ({
  verifyAndWriteCells: (...args: unknown[]) => verifyAndWriteCellsMock(...args),
}));

const appendDiffLogMock = vi.fn();
appendDiffLogMock.mockReturnValue(null);
vi.mock("@/lib/log", () => ({
  appendDiffLog: (...args: unknown[]) => appendDiffLogMock(...args),
}));

vi.mock("@/lib/sync/seen-cache", () => ({
  loadSeenCache: () => new Map(),
  saveSeenCache: () => {},
}));

const fakeAuth = {} as OAuth2Client;

const ALL_HEADERS = [...REQUIRED_HEADERS, ...ADDED_HEADERS];

function row(values: Partial<Record<(typeof ALL_HEADERS)[number], string>>): string[] {
  return ALL_HEADERS.map((h) => values[h as (typeof ALL_HEADERS)[number]] ?? "");
}

function headerCol(name: string): number {
  return ALL_HEADERS.indexOf(name as (typeof ALL_HEADERS)[number]);
}

function fetchedMessage(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "m1",
    threadId: "t1",
    date: new Date("2026-01-03T00:00:00Z"),
    from: "hr@acme.com",
    headers: {},
    subject: "Re: role",
    bodySnippet: "",
    ...overrides,
  };
}

describe("runSync", () => {
  beforeEach(() => {
    readJobsSheetMock.mockReset();
    getMyEmailMock.mockReset();
    searchMessageIdsMock.mockReset();
    getMessageMock.mockReset();
    getThreadMessagesMock.mockReset();
    verifyAndWriteCellsMock.mockReset();
    appendDiffLogMock.mockClear();
  });

  it("writes Emailed On and Replied On, and sets status Replied, for a job with a sent email and a reply", async () => {
    readJobsSheetMock.mockResolvedValue({
      headerRow: ALL_HEADERS,
      rows: [row({ Company: "Acme", "Contact Email": "hr@acme.com", Status: "Not applied" })],
    });
    getMyEmailMock.mockResolvedValue("me@example.com");

    // sent query returns one message id; bounce query returns none.
    searchMessageIdsMock.mockImplementation((_auth: unknown, query: string) => {
      if (query.startsWith("in:sent")) return Promise.resolve(["sent-1"]);
      if (query.startsWith("from:(mailer-daemon")) return Promise.resolve([]);
      return Promise.resolve([]); // reply text queries: nothing extra beyond the thread
    });
    getMessageMock.mockImplementation((_auth: unknown, id: string) => {
      if (id === "sent-1") {
        return Promise.resolve(
          fetchedMessage({
            id: "sent-1",
            threadId: "thread-1",
            date: new Date("2026-01-01T00:00:00Z"),
            from: "me@example.com",
            subject: "Application",
          }),
        );
      }
      throw new Error(`unexpected getMessage(${id})`);
    });
    getThreadMessagesMock.mockResolvedValue([
      fetchedMessage({
        id: "sent-1",
        threadId: "thread-1",
        date: new Date("2026-01-01T00:00:00Z"),
        from: "me@example.com",
        subject: "Application",
      }),
      fetchedMessage({
        id: "reply-1",
        threadId: "thread-1",
        date: new Date("2026-01-03T00:00:00Z"),
        from: "hr@acme.com",
        subject: "Re: role",
      }),
    ]);

    verifyAndWriteCellsMock.mockImplementation((_auth: unknown, writes: Array<{ column?: string }>) =>
      Promise.resolve({ applied: writes, skipped: [] }),
    );

    const { runSync } = await import("@/lib/sync/run");
    const summary = await runSync(fakeAuth);

    expect(summary.emailedSet).toBe(1);
    expect(summary.repliesFound).toBe(1);
    expect(summary.examined).toBe(1);
    expect(summary.errors).toEqual([]);

    const writes = verifyAndWriteCellsMock.mock.calls[0][1] as Array<{
      columnIndex: number;
      newValue: string;
    }>;
    const statusWrite = writes.find((w) => w.columnIndex === headerCol("Status"));
    expect(statusWrite?.newValue).toBe("Replied");
    const repliedOnWrite = writes.find((w) => w.columnIndex === headerCol("Replied On"));
    expect(repliedOnWrite?.newValue).toBe("03-Jan-2026");
  });

  it("reports an error for a row instead of throwing, and continues", async () => {
    readJobsSheetMock.mockResolvedValue({
      headerRow: ALL_HEADERS,
      rows: [row({ Company: "Broken Co", "Contact Email": "x@acme.com" })],
    });
    getMyEmailMock.mockResolvedValue("me@example.com");
    searchMessageIdsMock.mockRejectedValue(new Error("Gmail quota exceeded"));
    verifyAndWriteCellsMock.mockResolvedValue({ applied: [], skipped: [] });

    const { runSync } = await import("@/lib/sync/run");
    const summary = await runSync(fakeAuth);

    expect(summary.examined).toBe(0);
    expect(summary.errors).toHaveLength(1);
    expect(summary.errors[0]).toContain("Broken Co");
  });

  it("throws a clear error when an added column is missing (migrate not run yet)", async () => {
    readJobsSheetMock.mockResolvedValue({ headerRow: [...REQUIRED_HEADERS], rows: [] });

    const { runSync } = await import("@/lib/sync/run");
    await expect(runSync(fakeAuth)).rejects.toThrow(/migrate/);
  });
});
