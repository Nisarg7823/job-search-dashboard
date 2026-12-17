import { describe, expect, it } from "vitest";
import { parseFlexibleDate, startOfIstDay } from "@/lib/dates";
import type { Job } from "@/lib/jobs/parse";
import {
  computeBreakdown,
  computeDailySeries,
  computeMetrics,
  dateRangeForDays,
  isUntouchedGood,
  matchesAge,
} from "@/lib/jobs/metrics";

let nextRow = 2;
function job(overrides: Partial<Job>): Job {
  return {
    tab: "Jobs",
    rowIndex: nextRow++,
    num: "",
    company: "Acme",
    role: "SDE",
    track: "SDE",
    location: "Remote",
    workMode: "Remote",
    experience: "",
    salary: "",
    fit: "",
    whyItFits: "",
    notes: "",
    source: "LinkedIn",
    link: null,
    contactEmails: [],
    dateAdded: null,
    status: "Not applied",
    appliedOn: null,
    emailedOn: null,
    repliedOn: null,
    followUpDue: null,
    gmailThread: null,
    lastSynced: null,
    ...overrides,
  };
}

const d = (s: string) => parseFlexibleDate(s)!;

describe("computeMetrics", () => {
  const range = { start: d("01-Jan-2026"), end: d("08-Jan-2026") }; // exclusive end: 1-7 Jan
  const today = d("07-Jan-2026");

  const jobs: Job[] = [
    job({ company: "A", dateAdded: d("01-Jan-2026"), status: "Emailed", emailedOn: d("01-Jan-2026") }),
    job({
      company: "B",
      dateAdded: d("02-Jan-2026"),
      status: "Replied",
      emailedOn: d("02-Jan-2026"),
      repliedOn: d("05-Jan-2026"),
    }),
    job({
      company: "C",
      dateAdded: d("03-Jan-2026"),
      status: "Applied",
      appliedOn: d("04-Jan-2026"),
    }),
    job({ company: "D", dateAdded: d("03-Jan-2026"), status: "Bounced", emailedOn: d("03-Jan-2026") }),
    job({ company: "E", dateAdded: d("06-Jan-2026"), status: "Not applied", fit: "Strong" }),
    job({ company: "F", dateAdded: d("20-Dec-2025"), status: "Not applied", fit: "Good" }),
    job({
      company: "G",
      dateAdded: d("01-Jan-2026"),
      status: "Emailed",
      emailedOn: d("01-Jan-2026"),
      followUpDue: d("07-Jan-2026"),
    }),
  ];

  it("counts added/emailed/applied/replied/bounced within range", () => {
    const m = computeMetrics(jobs, range, today);
    expect(m.added).toBe(6); // all but F (20-Dec-2025)
    expect(m.emailed).toBe(4); // A, B, D, G
    expect(m.applied).toBe(1); // C
    expect(m.replied).toBe(1); // B
    expect(m.bounced).toBe(1); // D
  });

  it("computes reply rate over the emailed cohort, replied any time", () => {
    const m = computeMetrics(jobs, range, today);
    // emailed cohort in range: A, B, D, G (4). Of those, replied (any time): B.
    expect(m.replyRate).toBe(25);
  });

  it("counts untouchedGood as Strong/Good, Not applied and added within the last 10 days, regardless of range", () => {
    const m = computeMetrics(jobs, range, today);
    expect(m.untouchedGood).toBe(1); // E; F is 18 days old so it is no longer worth chasing
  });

  it("counts followUpsDueToday as status Emailed with Follow-up Due <= today", () => {
    const m = computeMetrics(jobs, range, today);
    expect(m.followUpsDueToday).toBe(1); // G
  });

  it("computes average days to reply for replied rows", () => {
    const m = computeMetrics(jobs, range, today);
    expect(m.avgDaysToReply).toBe(3); // B: emailed 2-Jan, replied 5-Jan = 3 days
  });

  it("counts an 'applied' row via status Applied + Date Added in range, when Applied On is blank", () => {
    const onlyStatusApplied = [job({ dateAdded: d("03-Jan-2026"), appliedOn: null, status: "Applied" })];
    const m = computeMetrics(onlyStatusApplied, range, today);
    expect(m.applied).toBe(1);
  });

  it("returns 0 reply rate and null avg days to reply when nothing was emailed", () => {
    const m = computeMetrics([], range, today);
    expect(m.replyRate).toBe(0);
    expect(m.avgDaysToReply).toBeNull();
  });
});

describe("IST midnight edge cases", () => {
  it("a row Added exactly at IST midnight on the range start is included", () => {
    const range = { start: d("01-Jan-2026"), end: d("02-Jan-2026") };
    const jobs = [job({ dateAdded: startOfIstDay(d("01-Jan-2026")) })];
    const m = computeMetrics(jobs, range, d("01-Jan-2026"));
    expect(m.added).toBe(1);
  });

  it("a row Added on the range's exclusive end day is excluded", () => {
    const range = { start: d("01-Jan-2026"), end: d("02-Jan-2026") };
    const jobs = [job({ dateAdded: d("02-Jan-2026") })];
    const m = computeMetrics(jobs, range, d("01-Jan-2026"));
    expect(m.added).toBe(0);
  });
});

describe("dateRangeForDays", () => {
  it("builds an N-day range ending the day after `today` (exclusive end)", () => {
    const today = d("10-Jan-2026");
    const range = dateRangeForDays(today, 7);
    expect(range.start).toEqual(d("04-Jan-2026"));
    expect(range.end).toEqual(d("11-Jan-2026"));
  });
});

describe("computeDailySeries", () => {
  it("buckets added/emailed/applied/replied per IST day over the last N days", () => {
    const today = d("05-Jan-2026");
    const jobs: Job[] = [
      job({ dateAdded: d("03-Jan-2026") }),
      job({ dateAdded: d("03-Jan-2026"), emailedOn: d("03-Jan-2026") }),
      job({ dateAdded: d("04-Jan-2026"), appliedOn: d("04-Jan-2026") }),
      job({ dateAdded: d("01-Jan-2026"), repliedOn: d("05-Jan-2026") }),
    ];
    const series = computeDailySeries(jobs, 5, today);
    expect(series).toHaveLength(5);
    const jan3 = series.find((p) => p.date === "2026-01-03")!;
    expect(jan3.added).toBe(2);
    expect(jan3.emailed).toBe(1);
    const jan4 = series.find((p) => p.date === "2026-01-04")!;
    expect(jan4.applied).toBe(1);
    const jan5 = series.find((p) => p.date === "2026-01-05")!;
    expect(jan5.replied).toBe(1);
  });
});

describe("computeBreakdown", () => {
  it("groups by field with counts and reply rate", () => {
    const jobs: Job[] = [
      job({ track: "SDE", emailedOn: d("01-Jan-2026"), repliedOn: d("02-Jan-2026") }),
      job({ track: "SDE", emailedOn: d("01-Jan-2026") }),
      job({ track: "FDE", emailedOn: d("01-Jan-2026"), repliedOn: d("02-Jan-2026") }),
    ];
    const breakdown = computeBreakdown(jobs, "track");
    const sde = breakdown.find((b) => b.key === "SDE")!;
    expect(sde.count).toBe(2);
    expect(sde.replyRate).toBe(50);
    const fde = breakdown.find((b) => b.key === "FDE")!;
    expect(fde.count).toBe(1);
    expect(fde.replyRate).toBe(100);
  });

  it("groups messy source and work mode spellings into one bucket each", () => {
    const jobs: Job[] = [
      job({ source: "LinkedIn (24h)", workMode: "Hybrid (3 days office)" }),
      job({ source: "LinkedIn Post", workMode: "Hybrid (office 25%+)" }),
      job({ source: "Company careers page (Ashby)", workMode: "Remote only" }),
    ];
    const bySource = computeBreakdown(jobs, "source");
    expect(bySource.find((b) => b.key === "LinkedIn")?.count).toBe(2);
    expect(bySource.find((b) => b.key === "Company listings")?.count).toBe(1);
    const byMode = computeBreakdown(jobs, "workMode");
    expect(byMode.find((b) => b.key === "Hybrid")?.count).toBe(2);
    expect(byMode.find((b) => b.key === "Remote")?.count).toBe(1);
  });

  it("breaks down by employment type", () => {
    const jobs: Job[] = [
      job({ workMode: "Full-time", role: "SDE" }),
      job({ workMode: "Remote", role: "AI Intern" }),
      job({ workMode: "Remote", role: "SDE" }),
    ];
    const byType = computeBreakdown(jobs, "employmentType");
    expect(byType.find((b) => b.key === "Full-time")?.count).toBe(1);
    expect(byType.find((b) => b.key === "Internship")?.count).toBe(1);
    expect(byType.find((b) => b.key === "Not stated")?.count).toBe(1);
  });

  it("labels a blank value distinctly", () => {
    const jobs: Job[] = [job({ track: "" })];
    const breakdown = computeBreakdown(jobs, "track");
    expect(breakdown[0].key).toBe("(blank)");
  });
});

describe("isUntouchedGood", () => {
  const now = d("20-Dec-2026");
  const base = { fit: "Strong" as const, status: "Not applied", dateAdded: d("15-Dec-2026") };

  it("accepts a recent Strong or Good role that has not been touched", () => {
    expect(isUntouchedGood(job(base), now)).toBe(true);
    expect(isUntouchedGood(job({ ...base, fit: "Good" }), now)).toBe(true);
  });

  it("keeps a role that is exactly 10 days old and drops one that is 11 days old", () => {
    expect(isUntouchedGood(job({ ...base, dateAdded: d("10-Dec-2026") }), now)).toBe(true);
    expect(isUntouchedGood(job({ ...base, dateAdded: d("09-Dec-2026") }), now)).toBe(false);
  });

  it("drops weaker fits, touched roles, emailed roles and roles with no date", () => {
    expect(isUntouchedGood(job({ ...base, fit: "Check" }), now)).toBe(false);
    expect(isUntouchedGood(job({ ...base, fit: "" }), now)).toBe(false);
    expect(isUntouchedGood(job({ ...base, status: "Applied" }), now)).toBe(false);
    expect(isUntouchedGood(job({ ...base, emailedOn: d("16-Dec-2026") }), now)).toBe(false);
    expect(isUntouchedGood(job({ ...base, dateAdded: null }), now)).toBe(false);
  });
});

describe("matchesAge", () => {
  const now = d("20-Dec-2026");
  const added = (s: string | null) => job({ dateAdded: s ? d(s) : null });

  it("all matches everything, including rows with no date", () => {
    expect(matchesAge(added(null), "all", now)).toBe(true);
    expect(matchesAge(added("01-Jan-2026"), "all", now)).toBe(true);
  });

  it("1w keeps roles added in the last 7 days, 2w the last 14", () => {
    expect(matchesAge(added("20-Dec-2026"), "1w", now)).toBe(true);
    expect(matchesAge(added("13-Dec-2026"), "1w", now)).toBe(true);
    expect(matchesAge(added("12-Dec-2026"), "1w", now)).toBe(false);
    expect(matchesAge(added("06-Dec-2026"), "2w", now)).toBe(true);
    expect(matchesAge(added("05-Dec-2026"), "2w", now)).toBe(false);
  });

  it("older keeps roles added more than 14 days ago", () => {
    expect(matchesAge(added("06-Dec-2026"), "older", now)).toBe(false);
    expect(matchesAge(added("05-Dec-2026"), "older", now)).toBe(true);
  });

  it("a row with no Date Added matches none of the time buckets", () => {
    expect(matchesAge(added(null), "1w", now)).toBe(false);
    expect(matchesAge(added(null), "2w", now)).toBe(false);
    expect(matchesAge(added(null), "older", now)).toBe(false);
  });
});
