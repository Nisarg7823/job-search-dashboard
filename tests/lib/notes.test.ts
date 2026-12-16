import { describe, expect, it } from "vitest";
import { formatDDMonYYYY } from "@/lib/dates";
import { extractEmailedDateFromNotes } from "@/lib/jobs/notes";

describe("extractEmailedDateFromNotes", () => {
  it("extracts a day-month next to 'emailed', using the given year", () => {
    const date = extractEmailedDateFromNotes("emailed Nischay 16-Dec", 2026);
    expect(date && formatDDMonYYYY(date)).toBe("16-Dec-2026");
  });

  it("recognizes 'sent', 'mailed', 'outreach', 'contacted' as well", () => {
    expect(formatDDMonYYYY(extractEmailedDateFromNotes("sent 3 Jan", 2026)!)).toBe("03-Jan-2026");
    expect(formatDDMonYYYY(extractEmailedDateFromNotes("mailed 3-Jan", 2026)!)).toBe("03-Jan-2026");
    expect(formatDDMonYYYY(extractEmailedDateFromNotes("outreach 3/Jan", 2026)!)).toBe("03-Jan-2026");
    expect(formatDDMonYYYY(extractEmailedDateFromNotes("contacted 3 Jan", 2026)!)).toBe("03-Jan-2026");
  });

  it("returns null when there's no year to anchor to", () => {
    expect(extractEmailedDateFromNotes("emailed 16-Dec", null)).toBeNull();
  });

  it("returns null when there's no recognizable date", () => {
    expect(extractEmailedDateFromNotes("emailed recruiter, no reply yet", 2026)).toBeNull();
  });

  it("returns null when there's no emailed/sent keyword", () => {
    expect(extractEmailedDateFromNotes("skip recro 16-Dec", 2026)).toBeNull();
  });

  it("returns null for blank notes", () => {
    expect(extractEmailedDateFromNotes("", 2026)).toBeNull();
  });
});
