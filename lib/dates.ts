import { addDays as dateFnsAddDays } from "date-fns";
import { fromZonedTime, formatInTimeZone } from "date-fns-tz";

// Hardcoded, not read from env: §6 Non-negotiables says "Everything in IST" —
// this file is imported by client components too, which can't read server
// env (TZ_NAME in .env.local is honored by lib/env.ts for the scripts/API
// routes that use it, but the display timezone itself never varies).
export const IST_TZ = "Asia/Kolkata";

// Sheets/Excel serial dates count days from 1899-12-30 (serial 0), ignoring
// timezone entirely — the integer part is a plain calendar date.
const SERIAL_EPOCH_UTC_MS = Date.UTC(1899, 11, 30);

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
] as const;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Builds the IST-midnight instant for a calendar date, or null if it doesn't exist (e.g. 30 Feb). */
function buildIstDate(year: number, month: number, day: number): Date | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const key = `${year}-${pad2(month)}-${pad2(day)}`;
  const date = fromZonedTime(`${key}T00:00:00`, IST_TZ);
  if (Number.isNaN(date.getTime())) return null;
  const roundTrip = formatInTimeZone(date, IST_TZ, "yyyy-MM-dd");
  return roundTrip === key ? date : null;
}

function fromSerial(serial: number): Date | null {
  if (!Number.isFinite(serial) || serial < 0) return null;
  const days = Math.floor(serial);
  const utc = new Date(SERIAL_EPOCH_UTC_MS + days * 86400000);
  return buildIstDate(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate());
}

function resolveYear(raw: string): number {
  if (raw.length === 4) return Number(raw);
  const yy = Number(raw);
  return 2000 + yy;
}

/**
 * Parses a date from a sheet cell. Accepts `DD-Mon-YYYY`, `DD-Mon-YY`,
 * `DD/MM/YYYY`, `YYYY-MM-DD`, and Google Sheets serial numbers (as a number
 * or a purely numeric string). Returns an IST-midnight `Date`, or `null` if
 * the input is empty, unrecognized, or not a real calendar date.
 */
export function parseFlexibleDate(input: string | number | null | undefined): Date | null {
  if (input === null || input === undefined) return null;

  if (typeof input === "number") {
    return fromSerial(input);
  }

  const raw = input.trim();
  if (!raw) return null;

  if (/^\d+(\.\d+)?$/.test(raw)) {
    return fromSerial(Number(raw));
  }

  const dMonY = /^(\d{1,2})-([A-Za-z]{3})-(\d{2}|\d{4})$/.exec(raw);
  if (dMonY) {
    const day = Number(dMonY[1]);
    const month = MONTHS.indexOf(dMonY[2].toLowerCase() as (typeof MONTHS)[number]) + 1;
    if (month === 0) return null;
    const year = resolveYear(dMonY[3]);
    return buildIstDate(year, month, day);
  }

  const dSlashM = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
  if (dSlashM) {
    const day = Number(dSlashM[1]);
    const month = Number(dSlashM[2]);
    const year = Number(dSlashM[3]);
    return buildIstDate(year, month, day);
  }

  const yDashM = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw);
  if (yDashM) {
    const year = Number(yDashM[1]);
    const month = Number(yDashM[2]);
    const day = Number(yDashM[3]);
    return buildIstDate(year, month, day);
  }

  return null;
}

/** Formats a date as `DD-Mon-YYYY` (the sheet's canonical date format), in IST. */
export function formatDDMonYYYY(date: Date): string {
  return formatInTimeZone(date, IST_TZ, "dd-MMM-yyyy");
}

/** Formats a date for display: `16 Dec` for the reference year, `16 Dec 2025` otherwise. */
export function formatDisplayDate(date: Date, reference: Date = new Date()): string {
  const year = formatInTimeZone(date, IST_TZ, "yyyy");
  const refYear = formatInTimeZone(reference, IST_TZ, "yyyy");
  return year === refYear
    ? formatInTimeZone(date, IST_TZ, "d MMM")
    : formatInTimeZone(date, IST_TZ, "d MMM yyyy");
}

/** The IST calendar-day key (`YYYY-MM-DD`) a given instant falls on. */
export function istDateKey(date: Date): string {
  return formatInTimeZone(date, IST_TZ, "yyyy-MM-dd");
}

/** The calendar year a given instant falls on, in IST. */
export function istYear(date: Date): number {
  return Number(formatInTimeZone(date, IST_TZ, "yyyy"));
}

/** The IST-midnight instant for the calendar day a given instant falls on. */
export function startOfIstDay(date: Date = new Date()): Date {
  return fromZonedTime(`${istDateKey(date)}T00:00:00`, IST_TZ);
}

/** Today's IST-midnight instant. */
export function todayIst(): Date {
  return startOfIstDay(new Date());
}

/** Adds whole calendar days. Safe for IST since it has no DST (fixed UTC+5:30). */
export function addDays(date: Date, amount: number): Date {
  return dateFnsAddDays(date, amount);
}

export function nowIso(): string {
  return new Date().toISOString();
}
