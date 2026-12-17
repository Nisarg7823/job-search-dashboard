import { describe, expect, it } from "vitest";
import { normalizeEmploymentType, normalizeSource, normalizeWorkMode } from "@/lib/jobs/normalize";

describe("normalizeWorkMode", () => {
  it.each([
    ["Hybrid", "Hybrid"],
    ["Hybrid (3 days office)", "Hybrid"],
    ["Hybrid (office 25%+)", "Hybrid"],
    ["Hybrid (2 days office, 11 AM–8 PM)", "Hybrid"],
    ["On-site / Hybrid", "Hybrid"],
    ["Remote / hybrid", "Hybrid"],
    ["Remote or on-site", "Hybrid"],
    ["Remote", "Remote"],
    ["Remote only", "Remote"],
    ["Remote (India)", "Remote"],
    ["Remote-first", "Remote"],
    ["100% remote", "Remote"],
    ["Work from home", "Remote"],
    ["Remote (3 PM–12 AM IST shift)", "Remote"],
    ["Remote + up to 80% travel", "Remote"],
    ["On-site", "On-site"],
    ["On-site (5 days)", "On-site"],
    ["Onsite, full-time", "On-site"],
    ["One month onsite", "On-site"],
    ["Onsite + 40–50% travel to US/Europe customers", "On-site"],
    ["Walk-in drive, Sat 10 Oct", "On-site"],
    ["Not stated", "Not stated"],
    ["Not verified", "Not stated"],
    ["n/a", "Not stated"],
    ["", "Not stated"],
    ["Full-time", "Not stated"],
    ["Permanent", "Not stated"],
  ])("maps %j to %s", (raw, expected) => {
    expect(normalizeWorkMode(raw)).toBe(expected);
  });
});

describe("normalizeEmploymentType", () => {
  it("reads full-time and permanent from the work mode column", () => {
    expect(normalizeEmploymentType({ workMode: "Full-time", role: "SDE" })).toBe("Full-time");
    expect(normalizeEmploymentType({ workMode: "Permanent", role: "SDE" })).toBe("Full-time");
    expect(normalizeEmploymentType({ workMode: "Onsite, full-time", role: "SDE" })).toBe("Full-time");
  });

  it("reads internship, contract and part-time from the role title", () => {
    expect(normalizeEmploymentType({ workMode: "Remote", role: "AI Engineer Intern" })).toBe("Internship");
    expect(normalizeEmploymentType({ workMode: "", role: "Software Engineering Internship" })).toBe("Internship");
    expect(normalizeEmploymentType({ workMode: "", role: "Contract Python Developer" })).toBe("Contract");
    expect(normalizeEmploymentType({ workMode: "", role: "Part-time Data Annotator" })).toBe("Part-time");
  });

  it("does not mistake Internal for Intern, and says Not stated when nothing is known", () => {
    expect(normalizeEmploymentType({ workMode: "Hybrid", role: "Internal Tools Engineer" })).toBe("Not stated");
    expect(normalizeEmploymentType({ workMode: "", role: "Backend Engineer" })).toBe("Not stated");
  });
});

describe("normalizeSource", () => {
  it.each([
    ["LinkedIn (24h)", "LinkedIn"],
    ["LinkedIn Post", "LinkedIn"],
    ["LinkedIn post (24h)", "LinkedIn"],
    ["LinkedIn", "LinkedIn"],
    ["Company careers page", "Company listings"],
    ["Official careers page", "Company listings"],
    ["Company careers page (Workday)", "Company listings"],
    ["Company site", "Company listings"],
    ["BCG Careers", "Company listings"],
    ["Kula (company careers)", "Company listings"],
    ["Lever", "Company listings"],
    ["Greenhouse", "Company listings"],
    ["Ashby", "Company listings"],
    ["recruitment.nic.in", "Company listings"],
    ["isro.gov.in", "Company listings"],
    ["cdac.in", "Company listings"],
    ["nita.ac.in", "Company listings"],
    ["cpri.res.in", "Company listings"],
    ["hirist.tech", "Hirist"],
    ["Cutshort", "Cutshort"],
    ["Indeed", "Indeed"],
    ["foundit", "Foundit"],
    ["Naukri", "Naukri"],
    ["AI Startup Jobs", "AI Startup Jobs"],
    ["Social post", "Social post"],
    ["Wellfound", "Wellfound"],
    ["", "Not stated"],
  ])("maps %j to %s", (raw, expected) => {
    expect(normalizeSource(raw)).toBe(expected);
  });
});
