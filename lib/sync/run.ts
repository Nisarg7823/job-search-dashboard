import type { OAuth2Client } from "google-auth-library";
import { formatDDMonYYYY, nowIso, todayIst } from "../dates";
import { env } from "../env";
import { getMyEmail } from "../google/gmail";
import { readJobsSheet } from "../google/sheets";
import { verifyAndWriteCells, type CellWrite } from "../google/writer";
import {
  ADDED_HEADERS,
  REQUIRED_HEADERS,
  buildHeaderIndex,
  parseJobRow,
  requireHeaderIndex,
  type Job,
} from "../jobs/parse";
import { appendDiffLog } from "../log";
import { runInBatches } from "./batch";
import { fetchEvidenceForJob } from "./evidence";
import { matchJob } from "./matcher";
import { loadSeenCache, saveSeenCache } from "./seen-cache";

type TabContext = {
  companyByRow: Map<number, string>;
  statusCol: number;
  emailedOnCol: number;
  repliedOnCol: number;
  followUpDueCol: number;
  lastSyncedCol: number;
  gmailThreadCol: number;
};

export type SyncSummary = {
  examined: number;
  emailedSet: number;
  repliesFound: number;
  bouncesFound: number;
  rejections: number;
  followUpsDueToday: number;
  cellsWritten: number;
  conflictsSkipped: number;
  errors: string[];
  logFile: string | null;
};

/** Runs the Gmail sync once: reads the sheet, matches evidence per job, writes only what changed (§Phase 3). */
export async function runSync(auth: OAuth2Client): Promise<SyncSummary> {
  const summary: SyncSummary = {
    examined: 0,
    emailedSet: 0,
    repliesFound: 0,
    bouncesFound: 0,
    rejections: 0,
    followUpsDueToday: 0,
    cellsWritten: 0,
    conflictsSkipped: 0,
    errors: [],
    logFile: null,
  };

  const tabContexts = new Map<string, TabContext>();
  const candidates: Job[] = [];

  for (const [tabIndex, tab] of env.sheetTabs.entries()) {
    const { headerRow, rows } = await readJobsSheet(auth, tab);
    const headerIndex = buildHeaderIndex(headerRow);

    const missingRequired = REQUIRED_HEADERS.filter(
      (name) => !headerIndex.has(name.trim().toLowerCase()),
    );
    const missingAdded = ADDED_HEADERS.filter(
      (name) => !headerIndex.has(name.trim().toLowerCase()),
    );
    const isPrimary = tabIndex === 0;

    if (missingRequired.length > 0) {
      if (isPrimary) requireHeaderIndex(headerIndex, missingRequired[0]);
      summary.errors.push(
        `Tab "${tab}": column "${missingRequired[0]}" not found, so the tab was skipped.`,
      );
      continue;
    }
    if (missingAdded.length > 0) {
      const message = `Column "${missingAdded[0]}" is missing — run \`npm run migrate -- --apply\` first.`;
      if (isPrimary) throw new Error(message);
      summary.errors.push(`Tab "${tab}": ${message}`);
      continue;
    }

    const companyCol = requireHeaderIndex(headerIndex, "Company");
    const companyByRow = new Map<number, string>();
    rows.forEach((row, i) => companyByRow.set(i + 2, (row[companyCol] ?? "").toString().trim()));

    tabContexts.set(tab, {
      companyByRow,
      statusCol: requireHeaderIndex(headerIndex, "Status"),
      emailedOnCol: requireHeaderIndex(headerIndex, "Emailed On"),
      repliedOnCol: requireHeaderIndex(headerIndex, "Replied On"),
      followUpDueCol: requireHeaderIndex(headerIndex, "Follow-up Due"),
      lastSyncedCol: requireHeaderIndex(headerIndex, "Last Synced"),
      gmailThreadCol: requireHeaderIndex(headerIndex, "Gmail Thread"),
    });

    rows.forEach((row, i) => {
      const parsed = parseJobRow(row, headerIndex, i + 2, tab);
      if (parsed && parsed.job.contactEmails.length > 0) candidates.push(parsed.job);
    });
  }

  const myEmail = (env.myEmail || (await getMyEmail(auth))).toLowerCase();
  const seenCache = loadSeenCache();

  const writes: CellWrite[] = [];
  const now = nowIso();

  await runInBatches(candidates, 10, async (job) => {
    const ctx = tabContexts.get(job.tab) as TabContext;
    try {
      const evidence = await fetchEvidenceForJob(
        auth,
        job.contactEmails,
        myEmail,
        env.gmailLookbackDays,
        seenCache,
      );
      const result = matchJob({
        job: {
          status: job.status,
          emailedOn: job.emailedOn,
          repliedOn: job.repliedOn,
          followUpDue: job.followUpDue,
          gmailThread: job.gmailThread,
        },
        myEmail,
        evidence,
        followUpDays: env.followUpDays,
      });

      let rowChanged = false;

      if (
        result.emailedOn &&
        (!job.emailedOn || result.emailedOn.getTime() !== job.emailedOn.getTime())
      ) {
        writes.push({
          rowIndex: job.rowIndex,
          tab: job.tab,
          columnIndex: ctx.emailedOnCol,
          expectedCurrent: job.emailedOn ? formatDDMonYYYY(job.emailedOn) : "",
          newValue: formatDDMonYYYY(result.emailedOn),
          column: "Emailed On",
        });
        summary.emailedSet += 1;
        rowChanged = true;
      }

      if (
        result.repliedOn &&
        (!job.repliedOn || result.repliedOn.getTime() !== job.repliedOn.getTime())
      ) {
        writes.push({
          rowIndex: job.rowIndex,
          tab: job.tab,
          columnIndex: ctx.repliedOnCol,
          expectedCurrent: job.repliedOn ? formatDDMonYYYY(job.repliedOn) : "",
          newValue: formatDDMonYYYY(result.repliedOn),
          column: "Replied On",
        });
        summary.repliesFound += 1;
        rowChanged = true;
        if (result.rejectionPhrase) summary.rejections += 1;
      }

      if (result.bouncedEmails.length > 0) summary.bouncesFound += 1;

      const currentFollowUp = job.followUpDue ? formatDDMonYYYY(job.followUpDue) : "";
      const nextFollowUp = result.followUpDue ? formatDDMonYYYY(result.followUpDue) : "";
      if (currentFollowUp !== nextFollowUp) {
        writes.push({
          rowIndex: job.rowIndex,
          tab: job.tab,
          columnIndex: ctx.followUpDueCol,
          expectedCurrent: currentFollowUp,
          newValue: nextFollowUp,
          column: "Follow-up Due",
        });
        rowChanged = true;
      }

      const currentThread = job.gmailThread ?? "";
      const nextThread = result.gmailThread ?? "";
      if (currentThread !== nextThread) {
        writes.push({
          rowIndex: job.rowIndex,
          tab: job.tab,
          columnIndex: ctx.gmailThreadCol,
          expectedCurrent: currentThread,
          newValue: nextThread,
          column: "Gmail Thread",
        });
        rowChanged = true;
      }

      if (result.status && result.status !== job.status) {
        writes.push({
          rowIndex: job.rowIndex,
          tab: job.tab,
          columnIndex: ctx.statusCol,
          expectedCurrent: job.status,
          newValue: result.status,
          column: "Status",
        });
        rowChanged = true;
      }

      // §3.6: Last Synced is only written when something else on the row changed.
      if (rowChanged) {
        writes.push({
          rowIndex: job.rowIndex,
          tab: job.tab,
          columnIndex: ctx.lastSyncedCol,
          expectedCurrent: job.lastSynced ?? "",
          newValue: now,
          column: "Last Synced",
        });
      }

      const finalStatus = result.status ?? job.status;
      const finalFollowUpDue = result.followUpDue;
      if (
        finalStatus === "Emailed" &&
        finalFollowUpDue &&
        finalFollowUpDue.getTime() <= todayIst().getTime()
      ) {
        summary.followUpsDueToday += 1;
      }

      summary.examined += 1;
    } catch (err) {
      summary.errors.push(
        `${job.company || "(no company)"} (row ${job.rowIndex}): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  });

  saveSeenCache(seenCache);

  const { applied, skipped } = await verifyAndWriteCells(auth, writes);
  summary.cellsWritten = applied.length;
  summary.conflictsSkipped = skipped.length;

  summary.logFile = appendDiffLog(
    "sync",
    applied.map((w) => ({
      rowIndex: w.rowIndex,
      company: `${tabContexts.get(w.tab ?? "")?.companyByRow.get(w.rowIndex) ?? ""} [${w.tab}]`,
      column: w.column ?? "",
      oldValue: w.expectedCurrent,
      newValue: w.newValue,
    })),
  );

  return summary;
}
