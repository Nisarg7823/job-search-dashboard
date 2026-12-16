import { describe, expect, it } from "vitest";
import { parseFlexibleDate } from "@/lib/dates";
import { previousEqualRange, resolveNamedRange } from "@/lib/jobs/range";

const d = (s: string) => parseFlexibleDate(s)!;

describe("resolveNamedRange", () => {
  const today = d("14-Jan-2026"); // a Wednesday

  it("today is just today", () => {
    const r = resolveNamedRange("today", today);
    expect(r.start).toEqual(d("14-Jan-2026"));
    expect(r.end).toEqual(d("15-Jan-2026"));
  });

  it("yesterday is the day before today", () => {
    const r = resolveNamedRange("yesterday", today);
    expect(r.start).toEqual(d("13-Jan-2026"));
    expect(r.end).toEqual(d("14-Jan-2026"));
  });

  it("thisWeek is Monday through the end of Sunday", () => {
    const r = resolveNamedRange("thisWeek", today);
    expect(r.start).toEqual(d("12-Jan-2026")); // Monday
    expect(r.end).toEqual(d("19-Jan-2026")); // next Monday (exclusive)
  });

  it("last7 covers the 7 days ending today, inclusive", () => {
    const r = resolveNamedRange("last7", today);
    expect(r.start).toEqual(d("08-Jan-2026"));
    expect(r.end).toEqual(d("15-Jan-2026"));
  });

  it("last30 covers the 30 days ending today, inclusive", () => {
    const r = resolveNamedRange("last30", today);
    expect(r.start).toEqual(d("16-Dec-2025"));
    expect(r.end).toEqual(d("15-Jan-2026"));
  });

  it("allTime starts far in the past and ends after today", () => {
    const r = resolveNamedRange("allTime", today);
    expect(r.end).toEqual(d("15-Jan-2026"));
    expect(r.start.getTime()).toBeLessThan(d("01-Jan-2000").getTime());
  });
});

describe("previousEqualRange", () => {
  it("returns the immediately preceding range of the same length", () => {
    const range = { start: d("08-Jan-2026"), end: d("15-Jan-2026") }; // 7 days
    const prev = previousEqualRange(range);
    expect(prev.start).toEqual(d("01-Jan-2026"));
    expect(prev.end).toEqual(d("08-Jan-2026"));
  });
});
