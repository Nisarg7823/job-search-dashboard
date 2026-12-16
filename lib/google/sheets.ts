import { google, sheets_v4 } from "googleapis";
import type { OAuth2Client } from "google-auth-library";
import { env, requireSheetId } from "../env";

export function getSheetsClient(auth: OAuth2Client): sheets_v4.Sheets {
  return google.sheets({ version: "v4", auth });
}

/** Confirms the sheet is reachable and every configured tab exists. */
export async function checkSheetsReachable(
  auth: OAuth2Client,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const sheets = getSheetsClient(auth);
    const spreadsheetId = requireSheetId();
    const res = await sheets.spreadsheets.get({ spreadsheetId });
    const titles = (res.data.sheets ?? []).map((s) => s.properties?.title);
    const missing = env.sheetTabs.filter((tab) => !titles.includes(tab));
    if (missing.length > 0) {
      return { ok: false, error: `Tab(s) not found in the spreadsheet: ${missing.join(", ")}` };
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

/** Reads a tab's header row and all data rows (row 2 onward), as raw strings. Defaults to the primary tab. */
export async function readJobsSheet(auth: OAuth2Client, tab: string = env.sheetTab): Promise<SheetTable> {
  const sheets = getSheetsClient(auth);
  const spreadsheetId = requireSheetId();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${tab}!A1:ZZ`,
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  const values = res.data.values ?? [];
  const [headerRow = [], ...rows] = values;
  return {
    headerRow: headerRow.map((h) => (h ?? "").toString()),
    rows: rows.map((row) => row.map((c) => (c === null || c === undefined ? "" : c.toString()))),
  };
}
