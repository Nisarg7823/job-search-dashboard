import { addDays } from "../dates";
import { detectRejection } from "./rejection";
import { isStatusUpgrade, STATUS_PRECEDENCE, type CanonicalStatus } from "../jobs/status";

export type GmailMessage = {
  id: string;
  threadId: string;
  date: Date;
  from: string;
  isAutoReply: boolean;
  bodySnippet: string;
};

export type ContactEvidence = {
  email: string;
  sent: GmailMessage[];
  bounced: boolean;
};

export type JobEvidence = {
  contacts: ContactEvidence[];
  replies: GmailMessage[];
};

export type MatchResult = {
  emailedOn: Date | null;
  repliedOn: Date | null;
  followUpDue: Date | null;
  gmailThread: string | null;
  /** The status to write, or null for "no change". */
  status: CanonicalStatus | null;
  bouncedEmails: string[];
  rejectionPhrase: string | null;
  notes: string[];
};

export type MatchJobInput = {
  job: {
    status: string;
    emailedOn: Date | null;
    repliedOn: Date | null;
    followUpDue: Date | null;
    gmailThread: string | null;
  };
  myEmail: string;
  evidence: JobEvidence;
  followUpDays: number;
};

const MANUAL_STATUSES: CanonicalStatus[] = ["Skipped", "On hold", "Closed"];
const TERMINAL_STATUSES: CanonicalStatus[] = [
  "Replied",
  "Rejected",
  "Bounced",
  "Skipped",
  "Closed",
  "On hold",
  "Interview",
];

export function threadUrl(threadId: string): string {
  return `https://mail.google.com/mail/u/0/#all/${threadId}`;
}

function earliest(messages: GmailMessage[]): GmailMessage | null {
  if (messages.length === 0) return null;
  return messages.reduce((a, b) => (a.date.getTime() <= b.date.getTime() ? a : b));
}

function isRecognizedStatus(status: string): status is CanonicalStatus {
  return (STATUS_PRECEDENCE as string[]).includes(status) || (MANUAL_STATUSES as string[]).includes(status);
}

/**
 * Pure decision function: given a job's current state and fetched Gmail
 * evidence, decides what to write. No I/O — the sync orchestrator (Phase 3
 * `lib/sync/run.ts`) is responsible for fetching evidence and applying the
 * result.
 */
export function matchJob({ job, myEmail, evidence, followUpDays }: MatchJobInput): MatchResult {
  const notes: string[] = [];
  const myEmailLower = myEmail.trim().toLowerCase();

  // §3.1 Sent evidence.
  const allSent = evidence.contacts.flatMap((c) => c.sent);
  const earliestSent = earliest(allSent);

  let emailedOn = job.emailedOn;
  if (earliestSent) {
    if (!emailedOn) {
      emailedOn = earliestSent.date;
    } else if (earliestSent.date.getTime() < emailedOn.getTime()) {
      notes.push(`Emailed On replaced with an earlier Gmail date: ${earliestSent.date.toISOString()}`);
      emailedOn = earliestSent.date;
    }
  }

  // §3.2 Reply evidence: not auto-reply, not from me, sent after Emailed On.
  const qualifyingReplies = evidence.replies
    .filter((m) => !m.isAutoReply)
    .filter((m) => m.from.trim().toLowerCase() !== myEmailLower)
    .filter((m) => !emailedOn || m.date.getTime() > emailedOn.getTime())
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const firstReply = qualifyingReplies[0] ?? null;

  let repliedOn = job.repliedOn;
  let gmailThread = job.gmailThread;
  let rejectionPhrase: string | null = null;

  if (firstReply) {
    if (!repliedOn || firstReply.date.getTime() < repliedOn.getTime()) {
      repliedOn = firstReply.date;
    }
    gmailThread = threadUrl(firstReply.threadId);
    rejectionPhrase = detectRejection(firstReply.bodySnippet);
  } else if (earliestSent && !gmailThread) {
    gmailThread = threadUrl(earliestSent.threadId);
  }

  // §3.3 Bounce evidence.
  const bouncedContacts = evidence.contacts.filter((c) => c.bounced);
  const bouncedEmails = bouncedContacts.map((c) => c.email);
  const allContactsBounced = evidence.contacts.length > 0 && bouncedContacts.length === evidence.contacts.length;
  if (bouncedEmails.length > 0 && !allContactsBounced) {
    notes.push(`Bounced for ${bouncedEmails.join(", ")}, but another address on this row was delivered.`);
  }

  // Status candidate from evidence, highest-signal first.
  let candidateStatus: CanonicalStatus | null = null;
  if (firstReply) {
    candidateStatus = rejectionPhrase ? "Rejected" : "Replied";
  } else if (allContactsBounced) {
    candidateStatus = "Bounced";
  } else if (emailedOn) {
    candidateStatus = "Emailed";
  }

  // §4.1 precedence: never downgrade; manual statuses only upgrade to Replied.
  const currentStatus = isRecognizedStatus(job.status) ? job.status : null;
  let status: CanonicalStatus | null = null;
  if (candidateStatus && currentStatus !== candidateStatus) {
    if (currentStatus === null) {
      status = candidateStatus;
    } else if (MANUAL_STATUSES.includes(currentStatus)) {
      if (candidateStatus === "Replied") {
        status = "Replied";
        notes.push(`Status upgraded from manual "${currentStatus}" to Replied — a real reply arrived.`);
      }
    } else if (isStatusUpgrade(currentStatus, candidateStatus)) {
      status = candidateStatus;
    }
  }

  // §3.5 Follow-up Due.
  const effectiveStatus = status ?? (currentStatus as CanonicalStatus | null);
  let followUpDue = job.followUpDue;
  if (effectiveStatus === "Emailed" && !repliedOn && emailedOn) {
    followUpDue = addDays(emailedOn, followUpDays);
  } else if (effectiveStatus && TERMINAL_STATUSES.includes(effectiveStatus)) {
    followUpDue = null;
  }

  return {
    emailedOn,
    repliedOn,
    followUpDue,
    gmailThread,
    status,
    bouncedEmails,
    rejectionPhrase,
    notes,
  };
}
