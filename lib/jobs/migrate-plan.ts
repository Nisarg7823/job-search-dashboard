import { formatDDMonYYYY, istYear, parseFlexibleDate } from "../dates";
import { extractEmailedDateFromNotes } from "./notes";
import { ADDED_HEADERS, REQUIRED_HEADERS, buildHeaderIndex, requireHeaderIndex } from "./parse";
import { classifyStatus } from "./status";

export type StatusChange = { rowIndex: number; oldValue: string; newValue: string };
export type EmailedOnBackfill = { rowIndex: number; newValue: string };

export type MigrationPlan = {
  missingHeaders: string[];
  statusChanges: StatusChange[];
  unmappedStatusCounts: Record<string, number>;
  emailedOnBackfills: EmailedOnBackfill[];
  totalCellChanges: number;
};

function isBlankRow(row: string[]): boolean {
  return row.every((c) => !c || !c.toString().trim());
}

/** Pure planning step for `npm run migrate`: what would change, with no I/O. */
export function computeMigrationPlan(headerRow: string[], rows: string[][]): MigrationPlan {
  const headerIndex = buildHeaderIndex(headerRow);
  for (const name of REQUIRED_HEADERS) requireHeaderIndex(headerIndex, name);

  const missingHeaders = ADDED_HEADERS.filter((h) => !headerIndex.has(h.trim().toLowerCase()));

  const statusIdx = requireHeaderIndex(headerIndex, "Status");
  const notesIdx = requireHeaderIndex(headerIndex, "Notes");
  const dateAddedIdx = requireHeaderIndex(headerIndex, "Date Added");
  const emailedOnIdx = headerIndex.get("emailed on");

  const statusChanges: StatusChange[] = [];
  const unmappedStatusCounts: Record<string, number> = {};
  const emailedOnBackfills: EmailedOnBackfill[] = [];

  rows.forEach((row, i) => {
    if (isBlankRow(row)) return;
    const rowIndex = i + 2;

    const rawStatus = (row[statusIdx] ?? "").toString().trim();
    const rawNotes = (row[notesIdx] ?? "").toString().trim();
    const classified = classifyStatus(rawStatus, rawNotes);
    if (classified === "unmapped") {
      const key = rawStatus || "(blank)";
      unmappedStatusCounts[key] = (unmappedStatusCounts[key] ?? 0) + 1;
    } else if (classified !== rawStatus) {
      statusChanges.push({ rowIndex, oldValue: rawStatus, newValue: classified });
    }

    const existingEmailedOn = emailedOnIdx !== undefined ? (row[emailedOnIdx] ?? "").toString().trim() : "";
    if (!existingEmailedOn) {
      const rawDateAdded = (row[dateAddedIdx] ?? "").toString().trim();
      const dateAdded = parseFlexibleDate(rawDateAdded);
      const year = dateAdded ? istYear(dateAdded) : null;
      const emailedDate = extractEmailedDateFromNotes(rawNotes, year);
      if (emailedDate) {
        emailedOnBackfills.push({ rowIndex, newValue: formatDDMonYYYY(emailedDate) });
      }
    }
  });

  return {
    missingHeaders: [...missingHeaders],
    statusChanges,
    unmappedStatusCounts,
    emailedOnBackfills,
    totalCellChanges: statusChanges.length + emailedOnBackfills.length,
  };
}
