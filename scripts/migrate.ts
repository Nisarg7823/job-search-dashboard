import { env } from "../lib/env";
import { getAuthorizedClient } from "../lib/google/auth";
import { readJobsSheet } from "../lib/google/sheets";
import { appendHeaderColumns, backupJobsTab, verifyAndWriteCells } from "../lib/google/writer";
import { appendDiffLog } from "../lib/log";
import { computeMigrationPlan } from "../lib/jobs/migrate-plan";
import { buildHeaderIndex, requireHeaderIndex } from "../lib/jobs/parse";

const APPLY = process.argv.includes("--apply");

function printReport(plan: ReturnType<typeof computeMigrationPlan>, label: string): void {
  console.log(`\n=== Migration ${label} ===\n`);

  console.log("Columns that would be added:");
  console.log(
    plan.missingHeaders.length ? plan.missingHeaders.map((h) => `  - ${h}`).join("\n") : "  (none)",
  );

  const statusGroups = new Map<string, number>();
  for (const change of plan.statusChanges) {
    const key = `${change.oldValue || "(blank)"} -> ${change.newValue}`;
    statusGroups.set(key, (statusGroups.get(key) ?? 0) + 1);
  }
  console.log("\nStatus mappings (old -> new : count):");
  console.log(
    statusGroups.size
      ? [...statusGroups.entries()].map(([k, count]) => `  ${k} : ${count}`).join("\n")
      : "  (none)",
  );

  console.log("\nUnmapped Status values (left as-is):");
  const unmapped = Object.entries(plan.unmappedStatusCounts);
  console.log(
    unmapped.length ? unmapped.map(([v, c]) => `  "${v}" : ${c}`).join("\n") : "  (none)",
  );

  console.log(`\nEmailed On backfills: ${plan.emailedOnBackfills.length}`);
  console.log(`\nTotal cells that would change: ${plan.totalCellChanges}`);
  console.log("");
}

async function migrateTab(
  client: ReturnType<typeof getAuthorizedClient>,
  tab: string,
): Promise<void> {
  const { headerRow, rows } = await readJobsSheet(client, tab);
  const plan = computeMigrationPlan(headerRow, rows);

  if (!APPLY) {
    printReport(plan, `dry run — tab "${tab}"`);
    return;
  }

  printReport(plan, `apply — tab "${tab}"`);

  const nothingToChange = plan.totalCellChanges === 0 && plan.missingHeaders.length === 0;
  if (nothingToChange) {
    console.log(`"${tab}": 0 changes — nothing to apply.`);
    return;
  }

  console.log(`Backing up "${tab}" before making changes...`);
  const backupName = await backupJobsTab(client, tab);
  console.log(`Backup created: ${backupName}`);

  let finalHeaderRow = headerRow;
  if (plan.missingHeaders.length > 0) {
    await appendHeaderColumns(client, headerRow.length, plan.missingHeaders, tab);
    finalHeaderRow = [...headerRow, ...plan.missingHeaders];
    console.log(`Added columns: ${plan.missingHeaders.join(", ")}`);
  }

  const headerIndex = buildHeaderIndex(finalHeaderRow);
  const statusCol = requireHeaderIndex(headerIndex, "Status");
  const companyCol = requireHeaderIndex(headerIndex, "Company");

  const writes = [
    ...plan.statusChanges.map((c) => ({
      tab,
      rowIndex: c.rowIndex,
      columnIndex: statusCol,
      expectedCurrent: c.oldValue,
      newValue: c.newValue,
      column: "Status",
    })),
    ...plan.emailedOnBackfills.map((b) => ({
      tab,
      rowIndex: b.rowIndex,
      columnIndex: requireHeaderIndex(headerIndex, "Emailed On"),
      expectedCurrent: "",
      newValue: b.newValue,
      column: "Emailed On",
    })),
  ];

  const { applied, skipped } = await verifyAndWriteCells(client, writes);

  const companyByRow = new Map<number, string>();
  rows.forEach((row, i) => companyByRow.set(i + 2, (row[companyCol] ?? "").toString().trim()));

  const logFile = appendDiffLog(
    "migrate",
    applied.map((w) => ({
      rowIndex: w.rowIndex,
      company: `${companyByRow.get(w.rowIndex) ?? ""} [${tab}]`,
      column: w.column ?? "",
      oldValue: w.expectedCurrent,
      newValue: w.newValue,
    })),
  );

  console.log(
    `\nApplied ${applied.length} cell write(s) on "${tab}".${logFile ? ` Logged to ${logFile}.` : ""}`,
  );
  if (skipped.length > 0) {
    console.log(
      `Skipped ${skipped.length} cell(s) that changed since this run started (re-run migrate to pick them up):`,
    );
    for (const s of skipped) {
      console.log(
        `  row ${s.write.rowIndex}: expected "${s.write.expectedCurrent}", found "${s.actualCurrent}"`,
      );
    }
  }
}

async function main(): Promise<void> {
  const client = getAuthorizedClient();
  console.log(`Tabs: ${env.sheetTabs.join(", ")}`);
  for (const tab of env.sheetTabs) {
    await migrateTab(client, tab);
  }
  if (!APPLY) console.log("Run with `npm run migrate -- --apply` to apply these changes.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
