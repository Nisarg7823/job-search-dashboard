import { formatInTimeZone } from "date-fns-tz";
import { IST_TZ, addDays, startOfIstDay } from "../dates";
import type { DateRange } from "./metrics";

export type NamedRange = "today" | "yesterday" | "thisWeek" | "last7" | "last30" | "allTime";

/** Resolves a named range (§Phase 5's selector) relative to `today`, in IST. */
export function resolveNamedRange(name: NamedRange, today: Date): DateRange {
  const todayStart = startOfIstDay(today);
  switch (name) {
    case "today":
      return { start: todayStart, end: addDays(todayStart, 1) };
    case "yesterday":
      return { start: addDays(todayStart, -1), end: todayStart };
    case "thisWeek": {
      const isoDay = Number(formatInTimeZone(todayStart, IST_TZ, "i")); // 1 = Monday .. 7 = Sunday
      const monday = addDays(todayStart, -(isoDay - 1));
      return { start: monday, end: addDays(monday, 7) };
    }
    case "last7":
      return { start: addDays(todayStart, -6), end: addDays(todayStart, 1) };
    case "last30":
      return { start: addDays(todayStart, -29), end: addDays(todayStart, 1) };
    case "allTime":
      return { start: new Date(0), end: addDays(todayStart, 1) };
  }
}

/** The immediately preceding range of the same length, for the KPI cards' ▲/▼ comparison. */
export function previousEqualRange(range: DateRange): DateRange {
  const lengthMs = range.end.getTime() - range.start.getTime();
  return { start: new Date(range.start.getTime() - lengthMs), end: range.start };
}
