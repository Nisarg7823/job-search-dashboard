/**
 * The sheet's Work Mode and Source cells are free text ("Hybrid (3 days office)", "LinkedIn (24h)"),
 * so filters and breakdowns group them into a few stable values. The sheet itself is never changed.
 */

export const NOT_STATED = "Not stated";
export const COMPANY_LISTINGS = "Company listings";

export type WorkMode = "Remote" | "Hybrid" | "On-site" | typeof NOT_STATED;
export type EmploymentType =
  "Full-time" | "Contract" | "Internship" | "Part-time" | typeof NOT_STATED;

export function normalizeWorkMode(raw: string): WorkMode {
  const t = raw.toLowerCase();
  if (!t.trim()) return NOT_STATED;
  const hybrid = /hybrid/.test(t);
  const remote = /remote|work from home|\bwfh\b/.test(t);
  const onsite = /on-?site|walk-?in|\bwfo\b|in[- ]office/.test(t);
  if (hybrid || (remote && onsite)) return "Hybrid";
  if (remote) return "Remote";
  if (onsite) return "On-site";
  return NOT_STATED;
}

/** Employment type is rarely a column of its own: it shows up in Work Mode ("Full-time") or the role title. */
export function normalizeEmploymentType(job: { workMode: string; role: string }): EmploymentType {
  const text = `${job.workMode} ${job.role}`.toLowerCase();
  if (/\bintern(ship)?s?\b/.test(text)) return "Internship";
  if (/\bcontract(or)?\b|\bc2h\b|contract-to-hire/.test(text)) return "Contract";
  if (/part[- ]?time/.test(text)) return "Part-time";
  if (/full[- ]?time|\bpermanent\b/.test(text)) return "Full-time";
  return NOT_STATED;
}

const PLATFORM_NAMES: Record<string, string> = {
  "hirist.tech": "Hirist",
  hirist: "Hirist",
  foundit: "Foundit",
  bebee: "BeBee",
  dailyremote: "DailyRemote",
  ambitionbox: "AmbitionBox",
  jobleads: "JobLeads",
  "built in": "Built In",
  "remote rocketship": "Remote Rocketship",
  "working nomads": "Working Nomads",
};

export function normalizeSource(raw: string): string {
  const stripped = raw.replace(/\([^)]*\)/g, "").trim();
  const t = stripped.toLowerCase();
  if (!t) return NOT_STATED;
  if (t.includes("linkedin")) return "LinkedIn";
  // Tested on the raw text: the parenthesis is often what says so ("Kula (company careers)").
  if (
    /career|company|official|\b(lever|greenhouse|ashby|workable|workday|smartrecruiters)\b|\.(gov|ac|res|nic)\.in\b|\b(cdac|stpi)\.in\b/.test(
      raw.toLowerCase(),
    )
  ) {
    return COMPANY_LISTINGS;
  }
  const known = PLATFORM_NAMES[t];
  if (known) return known;
  return stripped.charAt(0).toUpperCase() + stripped.slice(1);
}
