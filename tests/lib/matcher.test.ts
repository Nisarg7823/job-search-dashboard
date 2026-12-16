import { describe, expect, it } from "vitest";
import { matchJob, threadUrl, type GmailMessage, type JobEvidence } from "@/lib/sync/matcher";

const MY_EMAIL = "me@example.com";
const FOLLOWUP_DAYS = 5;

function msg(overrides: Partial<GmailMessage>): GmailMessage {
  return {
    id: "m1",
    threadId: "t1",
    date: new Date("2026-01-02T00:00:00Z"),
    from: "hr@acme.com",
    isAutoReply: false,
    bodySnippet: "",
    ...overrides,
  };
}

function baseJob(overrides: Partial<Parameters<typeof matchJob>[0]["job"]> = {}) {
  return {
    status: "Not applied",
    emailedOn: null,
    repliedOn: null,
    followUpDue: null,
    gmailThread: null,
    ...overrides,
  };
}

function evidenceWithSent(email: string, sentDate: Date, threadId = "t-sent"): JobEvidence {
  return {
    contacts: [{ email, sent: [msg({ from: MY_EMAIL, date: sentDate, threadId })], bounced: false }],
    replies: [],
  };
}

describe("matchJob", () => {
  it("records Emailed On and status Emailed from a sent message alone", () => {
    const sentDate = new Date("2026-01-01T00:00:00Z");
    const result = matchJob({
      job: baseJob(),
      myEmail: MY_EMAIL,
      evidence: evidenceWithSent("hr@acme.com", sentDate, "t-sent"),
      followUpDays: FOLLOWUP_DAYS,
    });
    expect(result.emailedOn).toEqual(sentDate);
    expect(result.status).toBe("Emailed");
    expect(result.gmailThread).toBe(threadUrl("t-sent"));
    expect(result.followUpDue).toEqual(new Date("2026-01-06T00:00:00Z"));
  });

  it("a plain reply sets Replied On, status Replied, and the reply's thread", () => {
    const sentDate = new Date("2026-01-01T00:00:00Z");
    const replyDate = new Date("2026-01-03T00:00:00Z");
    const evidence: JobEvidence = {
      contacts: [{ email: "hr@acme.com", sent: [msg({ date: sentDate, threadId: "t-sent" })], bounced: false }],
      replies: [msg({ from: "hr@acme.com", date: replyDate, threadId: "t-reply" })],
    };
    const result = matchJob({ job: baseJob(), myEmail: MY_EMAIL, evidence, followUpDays: FOLLOWUP_DAYS });
    expect(result.repliedOn).toEqual(replyDate);
    expect(result.status).toBe("Replied");
    expect(result.gmailThread).toBe(threadUrl("t-reply"));
    expect(result.followUpDue).toBeNull();
  });

  it("ignores an auto-reply — status stays Emailed, no Replied On", () => {
    const sentDate = new Date("2026-01-01T00:00:00Z");
    const evidence: JobEvidence = {
      contacts: [{ email: "hr@acme.com", sent: [msg({ date: sentDate })], bounced: false }],
      replies: [msg({ from: "hr@acme.com", date: new Date("2026-01-01T01:00:00Z"), isAutoReply: true })],
    };
    const result = matchJob({ job: baseJob(), myEmail: MY_EMAIL, evidence, followUpDays: FOLLOWUP_DAYS });
    expect(result.repliedOn).toBeNull();
    expect(result.status).toBe("Emailed");
  });

  it("counts a reply from a different person at the same company domain", () => {
    const sentDate = new Date("2026-01-01T00:00:00Z");
    const evidence: JobEvidence = {
      contacts: [{ email: "hr@acme.com", sent: [msg({ date: sentDate })], bounced: false }],
      replies: [msg({ from: "hiring-manager@acme.com", date: new Date("2026-01-03T00:00:00Z") })],
    };
    const result = matchJob({ job: baseJob(), myEmail: MY_EMAIL, evidence, followUpDays: FOLLOWUP_DAYS });
    expect(result.status).toBe("Replied");
    expect(result.repliedOn).toEqual(new Date("2026-01-03T00:00:00Z"));
  });

  it("reports a bounce for one of two addresses without downgrading from Emailed", () => {
    const evidence: JobEvidence = {
      contacts: [
        { email: "hr@acme.com", sent: [msg({ date: new Date("2026-01-01T00:00:00Z") })], bounced: true },
        { email: "jobs@acme.com", sent: [msg({ date: new Date("2026-01-01T00:00:00Z") })], bounced: false },
      ],
      replies: [],
    };
    const result = matchJob({ job: baseJob(), myEmail: MY_EMAIL, evidence, followUpDays: FOLLOWUP_DAYS });
    expect(result.status).toBe("Emailed");
    expect(result.bouncedEmails).toEqual(["hr@acme.com"]);
  });

  it("sets status Bounced only when every contact address bounced", () => {
    const evidence: JobEvidence = {
      contacts: [{ email: "hr@acme.com", sent: [msg({ date: new Date("2026-01-01T00:00:00Z") })], bounced: true }],
      replies: [],
    };
    const result = matchJob({ job: baseJob(), myEmail: MY_EMAIL, evidence, followUpDays: FOLLOWUP_DAYS });
    expect(result.status).toBe("Bounced");
    expect(result.bouncedEmails).toEqual(["hr@acme.com"]);
  });

  it("detects a rejection phrase in the reply body and sets status Rejected", () => {
    const evidence: JobEvidence = {
      contacts: [{ email: "hr@acme.com", sent: [msg({ date: new Date("2026-01-01T00:00:00Z") })], bounced: false }],
      replies: [
        msg({
          from: "hr@acme.com",
          date: new Date("2026-01-03T00:00:00Z"),
          bodySnippet: "Unfortunately, we have decided to proceed with other candidates.",
        }),
      ],
    };
    const result = matchJob({ job: baseJob(), myEmail: MY_EMAIL, evidence, followUpDays: FOLLOWUP_DAYS });
    expect(result.status).toBe("Rejected");
  });

  it("never downgrades an Interview status", () => {
    const evidence: JobEvidence = {
      contacts: [{ email: "hr@acme.com", sent: [msg({ date: new Date("2026-01-01T00:00:00Z") })], bounced: true }],
      replies: [],
    };
    const result = matchJob({
      job: baseJob({ status: "Interview", emailedOn: new Date("2026-01-01T00:00:00Z") }),
      myEmail: MY_EMAIL,
      evidence,
      followUpDays: FOLLOWUP_DAYS,
    });
    expect(result.status).toBeNull();
  });

  it("upgrades a manually Skipped row to Replied when a real reply arrives, but not to Rejected", () => {
    const evidenceReplied: JobEvidence = {
      contacts: [{ email: "hr@acme.com", sent: [msg({ date: new Date("2026-01-01T00:00:00Z") })], bounced: false }],
      replies: [msg({ from: "hr@acme.com", date: new Date("2026-01-03T00:00:00Z"), bodySnippet: "Let's talk." })],
    };
    const replied = matchJob({
      job: baseJob({ status: "Skipped" }),
      myEmail: MY_EMAIL,
      evidence: evidenceReplied,
      followUpDays: FOLLOWUP_DAYS,
    });
    expect(replied.status).toBe("Replied");

    const evidenceBounced: JobEvidence = {
      contacts: [{ email: "hr@acme.com", sent: [msg({ date: new Date("2026-01-01T00:00:00Z") })], bounced: true }],
      replies: [],
    };
    const bounced = matchJob({
      job: baseJob({ status: "Skipped" }),
      myEmail: MY_EMAIL,
      evidence: evidenceBounced,
      followUpDays: FOLLOWUP_DAYS,
    });
    expect(bounced.status).toBeNull();
  });

  it("does not count a reply from myself", () => {
    const evidence: JobEvidence = {
      contacts: [{ email: "hr@acme.com", sent: [msg({ date: new Date("2026-01-01T00:00:00Z") })], bounced: false }],
      replies: [msg({ from: MY_EMAIL, date: new Date("2026-01-02T00:00:00Z") })],
    };
    const result = matchJob({ job: baseJob(), myEmail: MY_EMAIL, evidence, followUpDays: FOLLOWUP_DAYS });
    expect(result.status).toBe("Emailed");
    expect(result.repliedOn).toBeNull();
  });

  it("ignores a reply sent before the email went out", () => {
    const evidence: JobEvidence = {
      contacts: [{ email: "hr@acme.com", sent: [msg({ date: new Date("2026-01-05T00:00:00Z") })], bounced: false }],
      replies: [msg({ from: "hr@acme.com", date: new Date("2026-01-01T00:00:00Z") })],
    };
    const result = matchJob({ job: baseJob(), myEmail: MY_EMAIL, evidence, followUpDays: FOLLOWUP_DAYS });
    expect(result.repliedOn).toBeNull();
    expect(result.status).toBe("Emailed");
  });
});
