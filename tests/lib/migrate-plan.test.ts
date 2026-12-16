import { describe, expect, it } from "vitest";
import { REQUIRED_HEADERS } from "@/lib/jobs/parse";
import { computeMigrationPlan } from "@/lib/jobs/migrate-plan";

const BASE_HEADERS = [...REQUIRED_HEADERS];

function row(values: Partial<Record<(typeof REQUIRED_HEADERS)[number] | "Emailed On", string>>): string[] {
  return BASE_HEADERS.map((h) => values[h as (typeof REQUIRED_HEADERS)[number]] ?? "");
}

describe("computeMigrationPlan", () => {
  it("lists all five added columns as missing when none exist yet", () => {
    const plan = computeMigrationPlan(BASE_HEADERS, []);
    expect(plan.missingHeaders).toEqual(["Emailed On", "Replied On", "Follow-up Due", "Last Synced", "Gmail Thread"]);
  });

  it("reports no missing headers once they're all present", () => {
    const headers = [...BASE_HEADERS, "Emailed On", "Replied On", "Follow-up Due", "Last Synced", "Gmail Thread"];
    const plan = computeMigrationPlan(headers, []);
    expect(plan.missingHeaders).toEqual([]);
  });

  it("plans a Status normalization change and counts it", () => {
    const rows = [row({ Company: "Acme", Status: "emailed" }), row({ Company: "Beta", Status: "EMAILED" })];
    const plan = computeMigrationPlan(BASE_HEADERS, rows);
    expect(plan.statusChanges).toEqual([
      { rowIndex: 2, oldValue: "emailed", newValue: "Emailed" },
      { rowIndex: 3, oldValue: "EMAILED", newValue: "Emailed" },
    ]);
  });

  it("does not report a change when Status is already canonical", () => {
    const rows = [row({ Company: "Acme", Status: "Emailed" })];
    const plan = computeMigrationPlan(BASE_HEADERS, rows);
    expect(plan.statusChanges).toEqual([]);
  });

  it("collects unmapped Status values with counts, and does not touch them", () => {
    const rows = [
      row({ Company: "Acme", Status: "waiting on Rahul" }),
      row({ Company: "Beta", Status: "waiting on Rahul" }),
    ];
    const plan = computeMigrationPlan(BASE_HEADERS, rows);
    expect(plan.statusChanges).toEqual([]);
    expect(plan.unmappedStatusCounts).toEqual({ "waiting on Rahul": 2 });
  });

  it("backfills Emailed On from Notes, anchored to Date Added's year", () => {
    const rows = [row({ Company: "Acme", "Date Added": "01-Jan-2026", Notes: "emailed Nischay 16-Dec" })];
    const plan = computeMigrationPlan(BASE_HEADERS, rows);
    expect(plan.emailedOnBackfills).toEqual([{ rowIndex: 2, newValue: "16-Dec-2026" }]);
  });

  it("does not backfill Emailed On when the column already has a value", () => {
    const headers = [...BASE_HEADERS, "Emailed On"];
    const rows = [
      [...row({ Company: "Acme", "Date Added": "01-Jan-2026", Notes: "emailed Nischay 16-Dec" }), "10-Dec-2025"],
    ];
    const plan = computeMigrationPlan(headers, rows);
    expect(plan.emailedOnBackfills).toEqual([]);
  });

  it("skips fully blank rows", () => {
    const plan = computeMigrationPlan(BASE_HEADERS, [BASE_HEADERS.map(() => "")]);
    expect(plan.statusChanges).toEqual([]);
    expect(plan.emailedOnBackfills).toEqual([]);
  });

  it("skips divider rows that have no company", () => {
    const divider = BASE_HEADERS.map(() => "");
    divider[0] = "── Run date: 03-Dec-2026 ──";
    const plan = computeMigrationPlan(BASE_HEADERS, [divider]);
    expect(plan.statusChanges).toEqual([]);
    expect(plan.totalCellChanges).toBe(0);
  });

  it("totals cell changes across Status and Emailed On", () => {
    const rows = [row({ Company: "Acme", Status: "emailed", "Date Added": "01-Jan-2026", Notes: "sent 2-Jan" })];
    const plan = computeMigrationPlan(BASE_HEADERS, rows);
    expect(plan.totalCellChanges).toBe(plan.statusChanges.length + plan.emailedOnBackfills.length);
    expect(plan.totalCellChanges).toBe(2);
  });

  it("throws a clear error when a required header is missing", () => {
    const headers = BASE_HEADERS.filter((h) => h !== "Status");
    expect(() => computeMigrationPlan(headers, [])).toThrow(/Status/);
  });
});
