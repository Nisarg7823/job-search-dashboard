import type { OAuth2Client } from "google-auth-library";
import { formatInTimeZone } from "date-fns-tz";
import { IST_TZ } from "../dates";
import { env, requireSheetId } from "../env";
import { columnLetter } from "./a1";
import { getSheetsClient } from "./sheets";

export type CellWrite = {
  /** Tab the cell is on; defaults to the primary tab. */
  tab?: string;
  rowIndex: number; // 2-based sheet row
  columnIndex: number; // 0-based column index
  expectedCurrent: string; // value this change was computed from
  newValue: string;
  /** Optional, for logging only (e.g. "Status") — not used for the write itself. */
  column?: string;
};

export type SkippedWrite = { write: CellWrite; actualCurrent: string };

/**
 * Re-reads each target cell right before writing (§2.3: "other tools edit
 * this sheet concurrently"). Only writes cells whose current value still
 * matches what the change was computed from; the rest are skipped and
 * returned for the caller to log.
 */
export async function verifyAndWriteCells(
  auth: OAuth2Client,
  writes: CellWrite[],
): Promise<{ applied: CellWrite[]; skipped: SkippedWrite[] }> {
  if (writes.length === 0) return { applied: [], skipped: [] };

  const sheets = getSheetsClient(auth);
  const spreadsheetId = requireSheetId();

  const ranges = writes.map((w) => {
    const col = columnLetter(w.columnIndex);
    return `${w.tab ?? env.sheetTab}!${col}${w.rowIndex}:${col}${w.rowIndex}`;
  });
  const res = await sheets.spreadsheets.values.batchGet({
    spreadsheetId,
    ranges,
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  const valueRanges = res.data.valueRanges ?? [];

  const applied: CellWrite[] = [];
  const skipped: SkippedWrite[] = [];

  writes.forEach((write, i) => {
    const cellValue = valueRanges[i]?.values?.[0]?.[0];
    const actualCurrent = cellValue === undefined || cellValue === null ? "" : String(cellValue);
    if (actualCurrent === write.expectedCurrent) {
      applied.push(write);
    } else {
      skipped.push({ write, actualCurrent });
    }
  });

  if (applied.length > 0) {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId,
      requestBody: {
        valueInputOption: "RAW",
        data: applied.map((w) => ({
          range: `${w.tab ?? env.sheetTab}!${columnLetter(w.columnIndex)}${w.rowIndex}`,
          values: [[w.newValue]],
        })),
      },
    });
  }

  return { applied, skipped };
}

/** Appends header names starting at `startIndex0` (0-based) to row 1, widening the tab's grid first if needed. */
export async function appendHeaderColumns(
  auth: OAuth2Client,
  startIndex0: number,
  names: string[],
  tab: string = env.sheetTab,
): Promise<void> {
  if (names.length === 0) return;
  const sheets = getSheetsClient(auth);
  const spreadsheetId = requireSheetId();

  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const props = (meta.data.sheets ?? []).find((s) => s.properties?.title === tab)?.properties;
  const columnCount = props?.gridProperties?.columnCount ?? 0;
  const needed = startIndex0 + names.length;
  if (props?.sheetId !== undefined && props.sheetId !== null && columnCount < needed) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{ appendDimension: { sheetId: props.sheetId, dimension: "COLUMNS", length: needed - columnCount } }],
      },
    });
  }

  const startCol = columnLetter(startIndex0);
  const endCol = columnLetter(startIndex0 + names.length - 1);
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${tab}!${startCol}1:${endCol}1`,
    valueInputOption: "RAW",
    requestBody: { values: [names] },
  });
}

/** Duplicates a tab as `<tab>_backup_YYYYMMDD_HHmm` (IST). Throws on failure. */
export async function backupJobsTab(auth: OAuth2Client, tab: string = env.sheetTab): Promise<string> {
  const sheets = getSheetsClient(auth);
  const spreadsheetId = requireSheetId();

  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const sheet = (meta.data.sheets ?? []).find((s) => s.properties?.title === tab);
  const sheetId = sheet?.properties?.sheetId;
  if (sheetId === undefined || sheetId === null) {
    throw new Error(`Could not find sheetId for tab "${tab}" — aborting before any changes.`);
  }

  const timestamp = formatInTimeZone(new Date(), IST_TZ, "yyyyMMdd_HHmm");
  const newSheetName = `${tab}_backup_${timestamp}`;

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [{ duplicateSheet: { sourceSheetId: sheetId, newSheetName } }],
    },
  });

  return newSheetName;
}
