import { describe, expect, it } from "vitest";
import { followUpTemplate } from "@/lib/templates";

describe("followUpTemplate", () => {
  it("includes the role, company, job link and the sender's name", () => {
    const text = followUpTemplate({ role: "SDE", company: "Acme", link: "https://acme.com/job/1" });
    expect(text).toContain("SDE");
    expect(text).toContain("Acme");
    expect(text).toContain("https://acme.com/job/1");
    expect(text).toContain("Nisarg Patel");
  });

  it("omits the link line when there's no link", () => {
    const text = followUpTemplate({ role: "SDE", company: "Acme", link: null });
    expect(text).not.toContain("https://");
    expect(text).not.toMatch(/\n\n\n/);
  });
});
