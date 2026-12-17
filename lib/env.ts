import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

// Next.js loads .env.local itself for the app/API routes; standalone scripts
// run via tsx do not get that, so load it here too. Loading twice is harmless
// because dotenv never overrides a variable that is already set.
for (const file of [".env.local", ".env"]) {
  const filePath = path.join(process.cwd(), file);
  if (fs.existsSync(filePath)) {
    dotenv.config({ path: filePath });
  }
}

function readNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const sheetTab = process.env.SHEET_TAB ?? "Jobs";

function readTabs(): string[] {
  const listed = (process.env.SHEET_TABS ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  return listed.length > 0 ? listed : [sheetTab];
}

export const env = {
  sheetId: process.env.SHEET_ID ?? "",
  sheetTab,
  /** Every tab that is read and synced; the first is the primary tab. */
  sheetTabs: readTabs(),
  tzName: process.env.TZ_NAME ?? "Asia/Kolkata",
  followUpDays: readNumber("FOLLOWUP_DAYS", 5),
  syncCron: process.env.SYNC_CRON ?? "*/15 * * * *",
  gmailLookbackDays: readNumber("GMAIL_LOOKBACK_DAYS", 120),
  myEmail: process.env.MY_EMAIL ?? "",
};

export function requireSheetId(): string {
  if (!env.sheetId) {
    throw new Error("SHEET_ID is not set. Copy .env.example to .env.local and fill it in.");
  }
  return env.sheetId;
}
