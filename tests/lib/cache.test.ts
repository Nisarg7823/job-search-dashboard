import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OAuth2Client } from "google-auth-library";

const readJobsSheetMock = vi.fn();
vi.mock("@/lib/google/sheets", () => ({
  readJobsSheet: (...args: unknown[]) => readJobsSheetMock(...args),
}));

const REQUIRED_HEADERS = [
  "#",
  "Company",
  "Role",
  "Track",
  "Location",
  "Work Mode",
  "Experience",
  "Salary",
  "Fit",
  "Why it fits / notes",
  "Source",
  "Link",
  "Contact Email",
  "Date Added",
  "Status",
  "Applied On",
  "Notes",
];

const fakeAuth = {} as OAuth2Client;

describe("getJobs cache", () => {
  beforeEach(async () => {
    readJobsSheetMock.mockReset();
    const { clearJobsCache } = await import("@/lib/jobs/cache");
    clearJobsCache();
  });

  it("parses rows and reuses the cache on a second call within the TTL", async () => {
    readJobsSheetMock.mockResolvedValue({
      headerRow: REQUIRED_HEADERS,
      rows: [REQUIRED_HEADERS.map((h) => (h === "Company" ? "Acme" : ""))],
    });
    const { getJobs } = await import("@/lib/jobs/cache");

    const first = await getJobs(fakeAuth);
    expect(first.jobs).toHaveLength(1);
    expect(first.jobs[0].company).toBe("Acme");
    expect(first.cached).toBe(false);

    const second = await getJobs(fakeAuth);
    expect(second.cached).toBe(true);
    expect(readJobsSheetMock).toHaveBeenCalledTimes(1);
  });

  it("bypasses the cache when fresh is requested", async () => {
    readJobsSheetMock.mockResolvedValue({ headerRow: REQUIRED_HEADERS, rows: [] });
    const { getJobs } = await import("@/lib/jobs/cache");

    await getJobs(fakeAuth);
    const second = await getJobs(fakeAuth, { fresh: true });
    expect(second.cached).toBe(false);
    expect(readJobsSheetMock).toHaveBeenCalledTimes(2);
  });

  it("throws a clear error when a required header is missing", async () => {
    readJobsSheetMock.mockResolvedValue({
      headerRow: REQUIRED_HEADERS.filter((h) => h !== "Role"),
      rows: [],
    });
    const { getJobs } = await import("@/lib/jobs/cache");

    await expect(getJobs(fakeAuth)).rejects.toThrow(/Role/);
  });
});
