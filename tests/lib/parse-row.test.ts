import { describe, expect, it } from "vitest";
import {
  REQUIRED_HEADERS,
  buildHeaderIndex,
  parseJobRow,
  requireHeaderIndex,
} from "@/lib/jobs/parse";

const HEADER_ROW = [...REQUIRED_HEADERS];

function rowFor(values: Partial<Record<(typeof REQUIRED_HEADERS)[number], string>>): string[] {
  return HEADER_ROW.map((h) => values[h as (typeof REQUIRED_HEADERS)[number]] ?? "");
}

describe("buildHeaderIndex / requireHeaderIndex", () => {
  it("maps by name, case-insensitively and trimmed", () => {
    const index = buildHeaderIndex([" company ", "ROLE"]);
    expect(index.get("company")).toBe(0);
    expect(index.get("role")).toBe(1);
  });

  it("throws a clear error when a required header is missing", () => {
    const index = buildHeaderIndex(["Company"]);
    expect(() => requireHeaderIndex(index, "Role")).toThrow(/Role/);
  });
});

describe("parseJobRow", () => {
  it("returns null for a fully blank row", () => {
    const index = buildHeaderIndex(HEADER_ROW);
    expect(parseJobRow(rowFor({}), index, 2)).toBeNull();
  });

  it("parses a populated row and keeps the 2-based sheet row index", () => {
    const index = buildHeaderIndex(HEADER_ROW);
    const row = rowFor({
      Company: "Acme",
      Role: "SDE",
      Fit: "Strong",
      "Contact Email": "hr@acme.com",
      "Date Added": "16-Dec-2026",
      Status: "Not applied",
    });
    const result = parseJobRow(row, index, 42)!;
    expect(result.job.rowIndex).toBe(42);
    expect(result.job.company).toBe("Acme");
    expect(result.job.fit).toBe("Strong");
    expect(result.job.contactEmails).toEqual(["hr@acme.com"]);
    expect(result.warnings).toEqual([]);
  });

  it("keeps the row with a null date and a warning when the date is unrecognized", () => {
    const index = buildHeaderIndex(HEADER_ROW);
    const row = rowFor({ Company: "Acme", "Date Added": "garbage" });
    const result = parseJobRow(row, index, 3)!;
    expect(result.job.dateAdded).toBeNull();
    expect(result.warnings.length).toBe(1);
  });

  it("skips divider rows that have no company, such as monthly-tab run headings", () => {
    const divider = HEADER_ROW.map(() => "");
    divider[0] = "── Run date: 03-Dec-2026 (Run 10) ──";
    expect(parseJobRow(divider, buildHeaderIndex(HEADER_ROW), 3)).toBeNull();
  });

  it("records which tab the row came from", () => {
    const parsed = parseJobRow(rowFor({ Company: "Acme", Role: "SDE" }), buildHeaderIndex(HEADER_ROW), 5, "December");
    expect(parsed?.job.tab).toBe("December");
  });
});
