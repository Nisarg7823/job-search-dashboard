import { describe, expect, it } from "vitest";
import { classifyStatus, classifyText } from "@/lib/jobs/status";

describe("classifyText", () => {
  it.each([
    ["Interview scheduled", "Interview"],
    ["Rejected", "Rejected"],
    ["not moving forward", "Rejected"],
    ["regret to inform", "Rejected"],
    ["Replied", "Replied"],
    ["reply received", "Replied"],
    ["bounced", "Bounced"],
    ["Applied via portal", "Applied"],
    ["Not applied", "Not applied"],
    ["Emailed recruiter", "Emailed"],
    ["mailed HR", "Emailed"],
    ["sent outreach", "Emailed"],
    ["contacted on LinkedIn", "Emailed"],
    ["skip - recro", "Skipped"],
    ["not a fit", "Skipped"],
    ["too senior", "Skipped"],
    ["wrong stack", "Skipped"],
    ["on hold", "On hold"],
    ["closed", "Closed"],
    ["no longer accepting", "Closed"],
    ["expired", "Closed"],
    ["position filled", "Closed"],
    ["", "Not applied"],
    ["new", "Not applied"],
    ["todo", "Not applied"],
    ["-", "Not applied"],
  ])("classifies %j as %j", (input, expected) => {
    expect(classifyText(input)).toBe(expected);
  });

  it("is case-insensitive and trims", () => {
    expect(classifyText("  INTERVIEW  ")).toBe("Interview");
  });

  it("returns unmapped for unrecognized free text", () => {
    expect(classifyText("waiting to hear back from Rahul")).toBe("unmapped");
  });

  it("'applied' does not match 'not applied'", () => {
    expect(classifyText("Not applied")).toBe("Not applied");
  });
});

describe("classifyStatus", () => {
  it("uses Status alone when it's already specific", () => {
    expect(classifyStatus("Interview", "emailed 1-Dec")).toBe("Interview");
  });

  it("falls back to Notes only when Status is blank or Not applied", () => {
    expect(classifyStatus("", "emailed Nischay 16-Dec")).toBe("Emailed");
    expect(classifyStatus("Not applied", "bounced")).toBe("Bounced");
  });

  it("does not fall back to Notes for genuinely unmapped Status text", () => {
    expect(classifyStatus("waiting on Rahul", "emailed 16-Dec")).toBe("unmapped");
  });

  it("returns Not applied when neither Status nor Notes have evidence", () => {
    expect(classifyStatus("", "")).toBe("Not applied");
  });
});
