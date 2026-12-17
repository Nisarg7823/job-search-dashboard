import type { OAuth2Client } from "google-auth-library";
import { clearJobsCache } from "../jobs/cache";
import { runSync, type SyncSummary } from "./run";
import { clearSentCache } from "./sent";

const state = globalThis as unknown as { __syncInFlight?: Promise<SyncSummary> | null };

/** One sync at a time: a second caller joins the run already in progress. Caches are cleared afterwards. */
export function runSyncGuarded(auth: OAuth2Client): Promise<SyncSummary> {
  if (state.__syncInFlight) return state.__syncInFlight;

  const run = runSync(auth)
    .then((summary) => {
      clearJobsCache();
      clearSentCache();
      return summary;
    })
    .finally(() => {
      state.__syncInFlight = null;
    });
  state.__syncInFlight = run;
  return run;
}
