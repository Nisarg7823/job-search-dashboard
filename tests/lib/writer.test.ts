import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OAuth2Client } from "google-auth-library";

const batchGet = vi.fn();
const batchUpdate = vi.fn();
const valuesUpdate = vi.fn();
const sheetsBatchUpdate = vi.fn();
const spreadsheetsGet = vi.fn();
const getSheetsClientMock = vi.fn();
getSheetsClientMock.mockImplementation(() => ({
  spreadsheets: {
    get: spreadsheetsGet,
    batchUpdate: sheetsBatchUpdate,
    values: { batchGet, batchUpdate, update: valuesUpdate },
  },
}));

vi.mock("@/lib/google/sheets", () => ({
  getSheetsClient: (...args: unknown[]) => getSheetsClientMock(...args),
}));

const fakeAuth = {} as OAuth2Client;

describe("verifyAndWriteCells", () => {
  beforeEach(() => {
    batchGet.mockReset();
    batchUpdate.mockReset();
  });

  it("writes only the cells whose current value still matches expectedCurrent", async () => {
    batchGet.mockResolvedValue({
      data: {
        valueRanges: [{ values: [["Not applied"]] }, { values: [["someone changed this"]] }],
      },
    });
    batchUpdate.mockResolvedValue({});

    const { verifyAndWriteCells } = await import("@/lib/google/writer");
    const { applied, skipped } = await verifyAndWriteCells(fakeAuth, [
      { rowIndex: 2, columnIndex: 14, expectedCurrent: "Not applied", newValue: "Emailed" },
      { rowIndex: 3, columnIndex: 14, expectedCurrent: "Not applied", newValue: "Emailed" },
    ]);

    expect(applied).toHaveLength(1);
    expect(applied[0].rowIndex).toBe(2);
    expect(skipped).toHaveLength(1);
    expect(skipped[0].write.rowIndex).toBe(3);
    expect(skipped[0].actualCurrent).toBe("someone changed this");

    expect(batchUpdate).toHaveBeenCalledTimes(1);
    const call = batchUpdate.mock.calls[0][0];
    expect(call.requestBody.data).toHaveLength(1);
  });

  it("does not call batchUpdate when every write is skipped", async () => {
    batchGet.mockResolvedValue({ data: { valueRanges: [{ values: [["different"]] }] } });

    const { verifyAndWriteCells } = await import("@/lib/google/writer");
    const { applied, skipped } = await verifyAndWriteCells(fakeAuth, [
      { rowIndex: 2, columnIndex: 14, expectedCurrent: "Not applied", newValue: "Emailed" },
    ]);

    expect(applied).toHaveLength(0);
    expect(skipped).toHaveLength(1);
    expect(batchUpdate).not.toHaveBeenCalled();
  });

  it("is a no-op for an empty write list", async () => {
    const { verifyAndWriteCells } = await import("@/lib/google/writer");
    const { applied, skipped } = await verifyAndWriteCells(fakeAuth, []);
    expect(applied).toHaveLength(0);
    expect(skipped).toHaveLength(0);
    expect(batchGet).not.toHaveBeenCalled();
  });

  it("reads and writes each cell on the tab named in the write", async () => {
    batchGet.mockResolvedValue({ data: { valueRanges: [{ values: [[""]] }, { values: [[""]] }] } });
    batchUpdate.mockResolvedValue({});

    const { verifyAndWriteCells } = await import("@/lib/google/writer");
    await verifyAndWriteCells(fakeAuth, [
      { tab: "December", rowIndex: 4, columnIndex: 18, expectedCurrent: "", newValue: "03-Dec-2026" },
      { tab: "November", rowIndex: 9, columnIndex: 19, expectedCurrent: "", newValue: "x" },
    ]);

    expect(batchGet.mock.calls[0][0].ranges).toEqual(["December!S4:S4", "November!T9:T9"]);
    const data = batchUpdate.mock.calls[0][0].requestBody.data;
    expect(data.map((d: { range: string }) => d.range)).toEqual(["December!S4", "November!T9"]);
  });
});

describe("appendHeaderColumns", () => {
  beforeEach(() => {
    valuesUpdate.mockReset();
    sheetsBatchUpdate.mockReset();
    spreadsheetsGet.mockReset();
  });

  it("adds grid columns first when the tab is too narrow for the new headers", async () => {
    spreadsheetsGet.mockResolvedValue({
      data: { sheets: [{ properties: { title: "December", sheetId: 77, gridProperties: { columnCount: 18 } } }] },
    });
    sheetsBatchUpdate.mockResolvedValue({});
    valuesUpdate.mockResolvedValue({});

    const { appendHeaderColumns } = await import("@/lib/google/writer");
    await appendHeaderColumns(fakeAuth, 18, ["A", "B", "C", "D", "E"], "December");

    expect(sheetsBatchUpdate.mock.calls[0][0].requestBody.requests[0].appendDimension).toEqual({
      sheetId: 77,
      dimension: "COLUMNS",
      length: 5,
    });
    expect(valuesUpdate.mock.calls[0][0].range).toBe("December!S1:W1");
  });

  it("does not touch the grid when the tab is already wide enough", async () => {
    spreadsheetsGet.mockResolvedValue({
      data: { sheets: [{ properties: { title: "Jobs", sheetId: 1, gridProperties: { columnCount: 27 } } }] },
    });
    valuesUpdate.mockResolvedValue({});

    const { appendHeaderColumns } = await import("@/lib/google/writer");
    await appendHeaderColumns(fakeAuth, 17, ["A", "B"], "Jobs");

    expect(sheetsBatchUpdate).not.toHaveBeenCalled();
    expect(valuesUpdate.mock.calls[0][0].range).toBe("Jobs!R1:S1");
  });
});
