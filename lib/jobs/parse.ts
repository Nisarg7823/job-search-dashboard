// Filled in Phase 1 (sheet row -> Job parsing).
import type { CanonicalStatus } from "./status";

export type Job = {
  rowIndex: number;
  num: string;
  company: string;
  role: string;
  track: string;
  location: string;
  workMode: string;
  experience: string;
  salary: string;
  fit: "Strong" | "Good" | "Check" | "";
  notes: string;
  source: string;
  link: string | null;
  contactEmails: string[];
  dateAdded: Date | null;
  status: CanonicalStatus | string;
  appliedOn: Date | null;
  emailedOn: Date | null;
  repliedOn: Date | null;
  followUpDue: Date | null;
  gmailThread: string | null;
  lastSynced: string | null;
};
