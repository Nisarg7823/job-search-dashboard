import { z } from "zod";
import { parseFlexibleDate } from "../dates";
import type { CanonicalStatus } from "./status";

export type Job = {
  tab: string;
  rowIndex: number;
  num: string;
  company: string;
  role: string;
  track: string;
  location: string;
  workMode: string;
  experience: string;
  salary: string;
  fit: "Strong" | "Good" | "Check" | "";
  whyItFits: string;
  notes: string;
  source: string;
  link: string | null;
  contactEmails: string[];
  dateAdded: Date | null;
  status: CanonicalStatus | string;
  appliedOn: Date | null;
  emailedOn: Date | null;
  repliedOn: Date | null;
  followUpDue: Date | null;
  gmailThread: string | null;
  lastSynced: string | null;
};

export type ParsedRow = {
  job: Job;
  warnings: string[];
};

/** The sheet's existing columns (§2.1), matched by header name. */
export const REQUIRED_HEADERS = [
  "#",
  "Company",
  "Role",
  "Track",
  "Location",
  "Work Mode",
  "Experience",
  "Salary",
  "Fit",
  "Why it fits / notes",
  "Source",
  "Link",
  "Contact Email",
  "Date Added",
  "Status",
  "Applied On",
  "Notes",
] as const;

/** Columns this project adds if missing (§2.2). */
export const ADDED_HEADERS = [
  "Emailed On",
  "Replied On",
  "Follow-up Due",
  "Last Synced",
  "Gmail Thread",
] as const;

const emailSchema = z.string().email();

/** Splits a free-text contact field on `,`, `;`, `/` or whitespace into lowercased, de-duplicated, valid emails. */
export function splitContactEmails(raw: string): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/[,;/\s]+/)) {
    const candidate = part.trim().toLowerCase();
    if (!candidate) continue;
    if (!emailSchema.safeParse(candidate).success) continue;
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    result.push(candidate);
  }
  return result;
}

/** Normalizes the `Fit` column to one of the three canonical values, or `""`. */
export function normalizeFit(raw: string): Job["fit"] {
  const value = raw.trim().toLowerCase();
  if (value === "strong") return "Strong";
  if (value === "good") return "Good";
  if (value === "check") return "Check";
  return "";
}

/** Keeps `Link` only when it looks like a URL; otherwise `null` (e.g. "Open posting"). */
export function parseLink(raw: string): string | null {
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

/** Maps header names (case-insensitive, trimmed) to column indexes. */
export function buildHeaderIndex(headerRow: string[]): Map<string, number> {
  const index = new Map<string, number>();
  headerRow.forEach((header, i) => {
    const key = header.trim().toLowerCase();
    if (key && !index.has(key)) index.set(key, i);
  });
  return index;
}

export class MissingHeaderError extends Error {}

function indexOf(headerIndex: Map<string, number>, name: string): number | undefined {
  return headerIndex.get(name.trim().toLowerCase());
}

export function requireHeaderIndex(headerIndex: Map<string, number>, name: string): number {
  const i = indexOf(headerIndex, name);
  if (i === undefined) {
    throw new MissingHeaderError(
      `Required column "${name}" was not found in the sheet header row.`,
    );
  }
  return i;
}

function cell(row: string[], headerIndex: Map<string, number>, name: string): string {
  const i = indexOf(headerIndex, name);
  if (i === undefined) return "";
  return (row[i] ?? "").toString().trim();
}

function isBlankRow(row: string[]): boolean {
  return row.every((c) => !c || !c.toString().trim());
}

/** A real job row has a Company; blank rows and monthly-tab run headings ("── Run date … ──") do not. */
export function isJobRow(row: string[], headerIndex: Map<string, number>): boolean {
  if (isBlankRow(row)) return false;
  return cell(row, headerIndex, "Company") !== "";
}

/**
 * Parses one sheet row into a `Job`, given the header→index map from
 * `buildHeaderIndex`. `rowIndex` is the 2-based sheet row number (for
 * writes). Returns `null` for a fully blank row. Bad dates are kept as
 * `null` with a warning rather than dropping the row.
 */
export function parseJobRow(
  row: string[],
  headerIndex: Map<string, number>,
  rowIndex: number,
  tab = "",
): ParsedRow | null {
  if (!isJobRow(row, headerIndex)) return null;

  const warnings: string[] = [];

  const dateAddedRaw = cell(row, headerIndex, "Date Added");
  const dateAdded = parseFlexibleDate(dateAddedRaw);
  if (dateAddedRaw && !dateAdded) {
    warnings.push(`Row ${rowIndex}: unrecognized "Date Added" value "${dateAddedRaw}".`);
  }

  const appliedOnRaw = cell(row, headerIndex, "Applied On");
  const appliedOn = parseFlexibleDate(appliedOnRaw);
  if (appliedOnRaw && !appliedOn) {
    warnings.push(`Row ${rowIndex}: unrecognized "Applied On" value "${appliedOnRaw}".`);
  }

  const emailedOnRaw = cell(row, headerIndex, "Emailed On");
  const emailedOn = parseFlexibleDate(emailedOnRaw);
  if (emailedOnRaw && !emailedOn) {
    warnings.push(`Row ${rowIndex}: unrecognized "Emailed On" value "${emailedOnRaw}".`);
  }

  const repliedOnRaw = cell(row, headerIndex, "Replied On");
  const repliedOn = parseFlexibleDate(repliedOnRaw);
  if (repliedOnRaw && !repliedOn) {
    warnings.push(`Row ${rowIndex}: unrecognized "Replied On" value "${repliedOnRaw}".`);
  }

  const followUpDueRaw = cell(row, headerIndex, "Follow-up Due");
  const followUpDue = parseFlexibleDate(followUpDueRaw);
  if (followUpDueRaw && !followUpDue) {
    warnings.push(`Row ${rowIndex}: unrecognized "Follow-up Due" value "${followUpDueRaw}".`);
  }

  const job: Job = {
    tab,
    rowIndex,
    num: cell(row, headerIndex, "#"),
    company: cell(row, headerIndex, "Company"),
    role: cell(row, headerIndex, "Role"),
    track: cell(row, headerIndex, "Track"),
    location: cell(row, headerIndex, "Location"),
    workMode: cell(row, headerIndex, "Work Mode"),
    experience: cell(row, headerIndex, "Experience"),
    salary: cell(row, headerIndex, "Salary"),
    fit: normalizeFit(cell(row, headerIndex, "Fit")),
    whyItFits: cell(row, headerIndex, "Why it fits / notes"),
    notes: cell(row, headerIndex, "Notes"),
    source: cell(row, headerIndex, "Source"),
    link: parseLink(cell(row, headerIndex, "Link")),
    contactEmails: splitContactEmails(cell(row, headerIndex, "Contact Email")),
    dateAdded,
    status: cell(row, headerIndex, "Status"),
    appliedOn,
    emailedOn,
    repliedOn,
    followUpDue,
    gmailThread: cell(row, headerIndex, "Gmail Thread") || null,
    lastSynced: cell(row, headerIndex, "Last Synced") || null,
  };

  return { job, warnings };
}
