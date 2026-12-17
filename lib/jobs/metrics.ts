import { addDays, istDateKey, startOfIstDay } from "../dates";
import { normalizeEmploymentType, normalizeSource, normalizeWorkMode } from "./normalize";
import type { Job } from "./parse";

/** `end` is exclusive — `[start, end)`. */
export type DateRange = { start: Date; end: Date };

export function dateRangeForDays(today: Date, days: number): DateRange {
  const end = addDays(startOfIstDay(today), 1);
  const start = addDays(end, -days);
  return { start, end };
}

function inRange(date: Date | null, range: DateRange): boolean {
  if (!date) return false;
  return date.getTime() >= range.start.getTime() && date.getTime() < range.end.getTime();
}

function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export type AgeFilter = "all" | "1w" | "2w" | "older";

export const AGE_OPTIONS: { value: AgeFilter; label: string }[] = [
  { value: "all", label: "Added: any time" },
  { value: "1w", label: "Last 1 week" },
  { value: "2w", label: "Last 2 weeks" },
  { value: "older", label: "Older than 2 weeks" },
];

/** Filters by Date Added. A row with no date only shows under "any time". */
export function matchesAge(job: Job, age: AgeFilter, now: Date): boolean {
  if (age === "all") return true;
  if (!job.dateAdded) return false;
  const ageDays = daysBetween(startOfIstDay(job.dateAdded), startOfIstDay(now));
  if (age === "1w") return ageDays <= 7;
  if (age === "2w") return ageDays <= 14;
  return ageDays > 14;
}

/** A strong or good role is only worth chasing while it is this fresh. */
export const UNTOUCHED_MAX_AGE_DAYS = 10;

/** Strong/Good role, still "Not applied", never emailed, and added within the last 10 days. */
export function isUntouchedGood(job: Job, now: Date): boolean {
  if (job.fit !== "Strong" && job.fit !== "Good") return false;
  if (job.status !== "Not applied" || job.emailedOn || !job.dateAdded) return false;
  const ageDays = daysBetween(startOfIstDay(job.dateAdded), startOfIstDay(now));
  return ageDays >= 0 && ageDays <= UNTOUCHED_MAX_AGE_DAYS;
}

export type Metrics = {
  added: number;
  emailed: number;
  applied: number;
  replied: number;
  bounced: number;
  /** Percentage, 0–100. */
  replyRate: number;
  followUpsDueToday: number;
  untouchedGood: number;
  avgDaysToReply: number | null;
};

/** §Phase 4 metrics for a date range. `today` drives "Follow-up Due <= today". */
export function computeMetrics(jobs: Job[], range: DateRange, today: Date): Metrics {
  const todayStart = startOfIstDay(today);

  const added = jobs.filter((j) => inRange(j.dateAdded, range)).length;

  const emailedCohort = jobs.filter((j) => inRange(j.emailedOn, range));
  const emailed = emailedCohort.length;

  const applied = jobs.filter(
    (j) =>
      inRange(j.appliedOn, range) ||
      (j.status === "Applied" && !j.appliedOn && inRange(j.dateAdded, range)),
  ).length;

  const replied = jobs.filter((j) => inRange(j.repliedOn, range)).length;

  const bounced = jobs.filter((j) => j.status === "Bounced" && inRange(j.emailedOn, range)).length;

  const repliedInCohort = emailedCohort.filter((j) => j.repliedOn).length;
  const replyRate = emailed > 0 ? Math.round((repliedInCohort / emailed) * 100) : 0;

  const followUpsDueToday = jobs.filter(
    (j) =>
      j.status === "Emailed" && j.followUpDue && j.followUpDue.getTime() <= todayStart.getTime(),
  ).length;

  const untouchedGood = jobs.filter((j) => isUntouchedGood(j, today)).length;

  const repliedRows = jobs.filter((j) => j.emailedOn && j.repliedOn);
  const avgDaysToReply =
    repliedRows.length > 0
      ? repliedRows.reduce((sum, j) => sum + daysBetween(j.emailedOn!, j.repliedOn!), 0) /
        repliedRows.length
      : null;

  return {
    added,
    emailed,
    applied,
    replied,
    bounced,
    replyRate,
    followUpsDueToday,
    untouchedGood,
    avgDaysToReply,
  };
}

export type DailyPoint = {
  date: string;
  added: number;
  emailed: number;
  applied: number;
  replied: number;
};

/** Per-IST-day counts for the last `days` days, ending on `today`. */
export function computeDailySeries(jobs: Job[], days: number, today: Date): DailyPoint[] {
  const todayKey = startOfIstDay(today);
  const points: DailyPoint[] = [];

  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(todayKey, -i);
    const key = istDateKey(day);
    points.push({
      date: key,
      added: jobs.filter((j) => j.dateAdded && istDateKey(j.dateAdded) === key).length,
      emailed: jobs.filter((j) => j.emailedOn && istDateKey(j.emailedOn) === key).length,
      applied: jobs.filter((j) => j.appliedOn && istDateKey(j.appliedOn) === key).length,
      replied: jobs.filter((j) => j.repliedOn && istDateKey(j.repliedOn) === key).length,
    });
  }

  return points;
}

export type BreakdownField = "fit" | "track" | "source" | "workMode" | "employmentType";

/** The grouped value a job has for a field: Work Mode, Source and Employment type are normalized. */
export function facetValue(job: Job, field: BreakdownField): string {
  switch (field) {
    case "workMode":
      return normalizeWorkMode(job.workMode);
    case "source":
      return normalizeSource(job.source);
    case "employmentType":
      return normalizeEmploymentType(job);
    default: {
      const raw = job[field];
      return raw && raw.trim() ? raw : "(blank)";
    }
  }
}

export type Breakdown = { key: string; count: number; replyRate: number };

/** Groups by the given field, with counts and each group's reply rate (replied ÷ emailed within the group). */
export function computeBreakdown(jobs: Job[], field: BreakdownField): Breakdown[] {
  const groups = new Map<string, Job[]>();
  for (const job of jobs) {
    const key = facetValue(job, field);
    const group = groups.get(key) ?? [];
    group.push(job);
    groups.set(key, group);
  }

  return [...groups.entries()].map(([key, group]) => {
    const emailedCount = group.filter((j) => j.emailedOn).length;
    const repliedCount = group.filter((j) => j.emailedOn && j.repliedOn).length;
    return {
      key,
      count: group.length,
      replyRate: emailedCount > 0 ? Math.round((repliedCount / emailedCount) * 100) : 0,
    };
  });
}
