import { describe, expect, it } from "vitest";
import { normalizeFit, parseLink, splitContactEmails } from "@/lib/jobs/parse";

describe("splitContactEmails", () => {
  it("returns an empty array for blank input", () => {
    expect(splitContactEmails("")).toEqual([]);
    expect(splitContactEmails("   ")).toEqual([]);
  });

  it("splits on comma, semicolon, slash and whitespace", () => {
    expect(splitContactEmails("a@x.com, b@x.com; c@x.com/d@x.com e@x.com")).toEqual([
      "a@x.com",
      "b@x.com",
      "c@x.com",
      "d@x.com",
      "e@x.com",
    ]);
  });

  it("lowercases addresses", () => {
    expect(splitContactEmails("Jane.Doe@Example.COM")).toEqual(["jane.doe@example.com"]);
  });

  it("drops invalid entries instead of throwing", () => {
    expect(splitContactEmails("not-an-email, real@example.com")).toEqual(["real@example.com"]);
  });

  it("de-duplicates", () => {
    expect(splitContactEmails("a@x.com, a@x.com")).toEqual(["a@x.com"]);
  });
});

describe("normalizeFit", () => {
  it.each([
    ["Strong", "Strong"],
    ["strong", "Strong"],
    ["  Good  ", "Good"],
    ["CHECK", "Check"],
    ["", ""],
    ["unknown value", ""],
  ])("normalizes %j to %j", (input, expected) => {
    expect(normalizeFit(input)).toBe(expected);
  });
});

describe("parseLink", () => {
  it("keeps a value that starts with http", () => {
    expect(parseLink("https://example.com/job/1")).toBe("https://example.com/job/1");
    expect(parseLink("http://example.com/job/1")).toBe("http://example.com/job/1");
  });

  it("returns null for non-URL text", () => {
    expect(parseLink("Open posting")).toBeNull();
    expect(parseLink("")).toBeNull();
  });
});
