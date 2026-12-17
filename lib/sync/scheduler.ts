import cron from "node-cron";
import { env } from "../env";
import { getAuthorizedClient, hasStoredToken } from "../google/auth";
import { runSyncGuarded } from "./guarded";

const state = globalThis as unknown as { __syncSchedulerStarted?: boolean };

function log(message: string): void {
  console.log(`[auto-sync] ${new Date().toISOString()} ${message}`);
}

async function runOnce(): Promise<void> {
  if (!hasStoredToken()) {
    log("skipped: not signed in yet (run `npm run auth`)");
    return;
  }
  try {
    const s = await runSyncGuarded(getAuthorizedClient());
    log(
      `done: examined=${s.examined} emailedSet=${s.emailedSet} replies=${s.repliesFound} ` +
        `bounces=${s.bouncesFound} cellsWritten=${s.cellsWritten} errors=${s.errors.length}`,
    );
    for (const e of s.errors) log(`error: ${e}`);
  } catch (err) {
    log(`failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** Starts the background sync inside the running server. Safe to call more than once. */
export function startSyncScheduler(): void {
  if (state.__syncSchedulerStarted) return;
  if (!cron.validate(env.syncCron)) {
    log(`not started: invalid SYNC_CRON "${env.syncCron}"`);
    return;
  }
  state.__syncSchedulerStarted = true;
  cron.schedule(env.syncCron, () => void runOnce(), { timezone: env.tzName });
  log(`scheduled "${env.syncCron}" (${env.tzName}); first run in 15s`);
  setTimeout(() => void runOnce(), 15_000);
}
