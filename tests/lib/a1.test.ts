import { describe, expect, it } from "vitest";
import { columnLetter } from "@/lib/google/a1";

describe("columnLetter", () => {
  it.each([
    [0, "A"],
    [1, "B"],
    [25, "Z"],
    [26, "AA"],
    [27, "AB"],
    [51, "AZ"],
    [52, "BA"],
  ])("maps 0-based index %i to %s", (index, expected) => {
    expect(columnLetter(index)).toBe(expected);
  });
});
