import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OAuth2Client } from "google-auth-library";

const batchGet = vi.fn();
const batchUpdate = vi.fn();
const getSheetsClientMock = vi.fn();
getSheetsClientMock.mockImplementation(() => ({
  spreadsheets: { values: { batchGet, batchUpdate } },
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
});
