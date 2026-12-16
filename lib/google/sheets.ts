import { google, sheets_v4 } from "googleapis";
import type { OAuth2Client } from "google-auth-library";
import { env, requireSheetId } from "../env";

export function getSheetsClient(auth: OAuth2Client): sheets_v4.Sheets {
  return google.sheets({ version: "v4", auth });
}

/** Confirms the sheet is reachable and the configured tab exists. */
export async function checkSheetsReachable(
  auth: OAuth2Client,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const sheets = getSheetsClient(auth);
    const spreadsheetId = requireSheetId();
    const res = await sheets.spreadsheets.get({ spreadsheetId });
    const titles = (res.data.sheets ?? []).map((s) => s.properties?.title);
    if (!titles.includes(env.sheetTab)) {
      return { ok: false, error: `Tab "${env.sheetTab}" not found in the spreadsheet.` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export type SheetTable = {
  headerRow: string[];
  rows: string[][];
};

/** Reads the configured tab's header row and all data rows (row 2 onward), as raw strings. */
export async function readJobsSheet(auth: OAuth2Client): Promise<SheetTable> {
  const sheets = getSheetsClient(auth);
  const spreadsheetId = requireSheetId();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${env.sheetTab}!A1:ZZ`,
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  const values = res.data.values ?? [];
  const [headerRow = [], ...rows] = values;
  return {
    headerRow: headerRow.map((h) => (h ?? "").toString()),
    rows: rows.map((row) => row.map((c) => (c === null || c === undefined ? "" : c.toString()))),
  };
}
