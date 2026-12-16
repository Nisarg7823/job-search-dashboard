import type { OAuth2Client } from "google-auth-library";
import { env } from "../env";
import { readJobsSheet } from "../google/sheets";
import {
  REQUIRED_HEADERS,
  buildHeaderIndex,
  parseJobRow,
  requireHeaderIndex,
  type Job,
} from "./parse";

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
export async function getJobs(
  auth: OAuth2Client,
  options: { fresh?: boolean } = {},
): Promise<GetJobsResult> {
  const now = Date.now();
  if (!options.fresh && cache && now - cache.fetchedAt < CACHE_TTL_MS) {
    return {
      jobs: cache.jobs,
      warnings: cache.warnings,
      fetchedAt: new Date(cache.fetchedAt).toISOString(),
      cached: true,
    };
  }

  const tables = await Promise.all(env.sheetTabs.map((tab) => readJobsSheet(auth, tab)));

  const jobs: Job[] = [];
  const warnings: string[] = [];
  tables.forEach(({ headerRow, rows }, tabIndex) => {
    const tab = env.sheetTabs[tabIndex];
    const headerIndex = buildHeaderIndex(headerRow);

    if (tabIndex === 0) {
      for (const name of REQUIRED_HEADERS) requireHeaderIndex(headerIndex, name);
    } else {
      const missing = REQUIRED_HEADERS.find((name) => !headerIndex.has(name.trim().toLowerCase()));
      if (missing) {
        warnings.push(`Tab "${tab}": column "${missing}" not found, so the whole tab was skipped.`);
        return;
      }
    }

    rows.forEach((row, i) => {
      const parsed = parseJobRow(row, headerIndex, i + 2, tab);
      if (!parsed) return;
      jobs.push(parsed.job);
      warnings.push(
        ...parsed.warnings.map((w) => (env.sheetTabs.length > 1 ? `[${tab}] ${w}` : w)),
      );
    });
  });

  cache = { fetchedAt: now, jobs, warnings };
  return { jobs, warnings, fetchedAt: new Date(now).toISOString(), cached: false };
}

export function clearJobsCache(): void {
  cache = null;
}
