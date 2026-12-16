import { describe, expect, it } from "vitest";
import {
  formatDDMonYYYY,
  formatDisplayDate,
  istDateKey,
  parseFlexibleDate,
} from "@/lib/dates";

describe("parseFlexibleDate", () => {
  it("parses DD-Mon-YYYY", () => {
    expect(formatDDMonYYYY(parseFlexibleDate("16-Dec-2026")!)).toBe("16-Dec-2026");
  });

  it("parses DD-Mon-YY", () => {
    expect(formatDDMonYYYY(parseFlexibleDate("16-Dec-26")!)).toBe("16-Dec-2026");
  });

  it("parses DD/MM/YYYY", () => {
    expect(formatDDMonYYYY(parseFlexibleDate("16/12/2026")!)).toBe("16-Dec-2026");
  });

  it("parses YYYY-MM-DD", () => {
    expect(formatDDMonYYYY(parseFlexibleDate("2026-12-16")!)).toBe("16-Dec-2026");
  });

  it("parses Google Sheets serial numbers", () => {
    // Serial 46007 is 2025-12-16 in the Sheets/Excel 1899-12-30 epoch.
    expect(formatDDMonYYYY(parseFlexibleDate(46007)!)).toBe("16-Dec-2025");
  });

  it("parses a numeric string as a serial number", () => {
    expect(formatDDMonYYYY(parseFlexibleDate("46007")!)).toBe("16-Dec-2025");
  });

  it("is case-insensitive on month abbreviations", () => {
    expect(formatDDMonYYYY(parseFlexibleDate("16-dec-2026")!)).toBe("16-Dec-2026");
  });

  it("rejects an impossible calendar date", () => {
    expect(parseFlexibleDate("30-Feb-2026")).toBeNull();
  });

  it("rejects garbage", () => {
    expect(parseFlexibleDate("not a date")).toBeNull();
    expect(parseFlexibleDate("")).toBeNull();
    expect(parseFlexibleDate(null)).toBeNull();
    expect(parseFlexibleDate(undefined)).toBeNull();
  });

  it("produces an IST-midnight instant (not shifted by UTC parsing)", () => {
    const date = parseFlexibleDate("16-Dec-2026")!;
    expect(istDateKey(date)).toBe("2026-12-16");
  });
});

describe("formatDisplayDate", () => {
  it("omits the year when it matches the reference year", () => {
    const date = parseFlexibleDate("16-Dec-2026")!;
    const reference = parseFlexibleDate("01-Jan-2026")!;
    expect(formatDisplayDate(date, reference)).toBe("16 Dec");
  });

  it("includes the year when it differs from the reference year", () => {
    const date = parseFlexibleDate("16-Dec-2025")!;
    const reference = parseFlexibleDate("01-Jan-2026")!;
    expect(formatDisplayDate(date, reference)).toBe("16 Dec 2025");
  });
});

describe("istDateKey", () => {
  it("keys by IST calendar day near a UTC day boundary", () => {
    // 2026-01-01T19:00:00Z is 2026-01-02 00:30 IST (UTC+5:30).
    const date = new Date("2026-01-01T19:00:00.000Z");
    expect(istDateKey(date)).toBe("2026-01-02");
  });
});
