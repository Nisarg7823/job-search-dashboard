import "../lib/env";
import { getAuthorizedClient } from "../lib/google/auth";
import { runSync } from "../lib/sync/run";

async function main(): Promise<void> {
  const client = getAuthorizedClient();
  const summary = await runSync(client);

  console.log("\n=== Sync summary ===\n");
  console.log(`Rows examined:        ${summary.examined}`);
  console.log(`Emailed On set:       ${summary.emailedSet}`);
  console.log(`Replies found:        ${summary.repliesFound}`);
  console.log(`Bounces found:        ${summary.bouncesFound}`);
  console.log(`Rejections detected:  ${summary.rejections}`);
  console.log(`Follow-ups due today: ${summary.followUpsDueToday}`);
  console.log(`Cells written:        ${summary.cellsWritten}`);
  console.log(`Conflicts skipped:    ${summary.conflictsSkipped}`);
  if (summary.logFile) console.log(`Logged to:            ${summary.logFile}`);
  if (summary.errors.length > 0) {
    console.log(`\nErrors (${summary.errors.length}):`);
    for (const e of summary.errors) console.log(`  - ${e}`);
  }
  console.log("");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
