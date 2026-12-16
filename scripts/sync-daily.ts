import cron from "node-cron";
import "../lib/env";
import { env } from "../lib/env";
import { getAuthorizedClient } from "../lib/google/auth";
import { runSync } from "../lib/sync/run";

function logLine(message: string): void {
  console.log(`[sync-daily] ${new Date().toISOString()} ${message}`);
}

async function runOnce(): Promise<void> {
  logLine("starting sync...");
  try {
    const client = getAuthorizedClient();
    const summary = await runSync(client);
    logLine(
      `done: examined=${summary.examined} emailedSet=${summary.emailedSet} ` +
        `repliesFound=${summary.repliesFound} bouncesFound=${summary.bouncesFound} ` +
        `rejections=${summary.rejections} followUpsDueToday=${summary.followUpsDueToday} ` +
        `cellsWritten=${summary.cellsWritten} conflictsSkipped=${summary.conflictsSkipped} ` +
        `errors=${summary.errors.length}`,
    );
    for (const e of summary.errors) logLine(`error: ${e}`);
  } catch (err) {
    logLine(`failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function main(): void {
  if (!cron.validate(env.syncCron)) {
    console.error(`[sync-daily] invalid SYNC_CRON expression: "${env.syncCron}"`);
    process.exitCode = 1;
    return;
  }

  logLine(`scheduling sync with cron "${env.syncCron}" in ${env.tzName}`);
  cron.schedule(env.syncCron, () => void runOnce(), { timezone: env.tzName });

  // Run once immediately on startup, so a freshly started process (or a
  // restart after a long downtime) does not wait for the next cron tick
  // before producing any feedback.
  void runOnce();
}

main();
