import type { OAuth2Client } from "google-auth-library";
import { readJobsSheet } from "../google/sheets";
import { REQUIRED_HEADERS, buildHeaderIndex, parseJobRow, requireHeaderIndex, type Job } from "./parse";

const CACHE_TTL_MS = 60_000;

type CacheEntry = {
  fetchedAt: number;
  jobs: Job[];
  warnings: string[];
};

let cache: CacheEntry | null = null;

export type GetJobsResult = {
  jobs: Job[];
  warnings: string[];
  fetchedAt: string;
  cached: boolean;
};

/** Reads and parses the sheet, cached for 60s. Pass `{ fresh: true }` to bypass the cache. */
export async function getJobs(auth: OAuth2Client, options: { fresh?: boolean } = {}): Promise<GetJobsResult> {
  const now = Date.now();
  if (!options.fresh && cache && now - cache.fetchedAt < CACHE_TTL_MS) {
    return {
      jobs: cache.jobs,
      warnings: cache.warnings,
      fetchedAt: new Date(cache.fetchedAt).toISOString(),
      cached: true,
    };
  }

  const { headerRow, rows } = await readJobsSheet(auth);
  const headerIndex = buildHeaderIndex(headerRow);
  for (const name of REQUIRED_HEADERS) {
    requireHeaderIndex(headerIndex, name);
  }

  const jobs: Job[] = [];
  const warnings: string[] = [];
  rows.forEach((row, i) => {
    const parsed = parseJobRow(row, headerIndex, i + 2);
    if (!parsed) return;
    jobs.push(parsed.job);
    warnings.push(...parsed.warnings);
  });

  cache = { fetchedAt: now, jobs, warnings };
  return { jobs, warnings, fetchedAt: new Date(now).toISOString(), cached: false };
}

export function clearJobsCache(): void {
  cache = null;
}
