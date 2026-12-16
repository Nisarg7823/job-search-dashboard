import { describe, expect, it } from "vitest";
import { buildJobQueries } from "@/lib/sync/queries";

describe("buildJobQueries", () => {
  it("builds a sent and bounce query per contact email", () => {
    const q = buildJobQueries(["hr@acme.com"], 120);
    expect(q.sent).toEqual(["in:sent to:hr@acme.com newer_than:120d"]);
    expect(q.bounce).toEqual(['from:(mailer-daemon OR postmaster) newer_than:120d "hr@acme.com"']);
  });

  it("includes a from:<email> reply query for every contact", () => {
    const q = buildJobQueries(["hr@acme.com"], 120);
    expect(q.reply).toContain("from:hr@acme.com newer_than:120d");
  });

  it("adds a from:*@domain reply query for a non-free-mail domain", () => {
    const q = buildJobQueries(["hr@acme.com"], 120);
    expect(q.reply).toContain("from:*@acme.com newer_than:120d");
  });

  it("does not add a domain-wide reply query for a free-mail domain", () => {
    const q = buildJobQueries(["recruiter@gmail.com"], 120);
    expect(q.reply).toContain("from:recruiter@gmail.com newer_than:120d");
    expect(q.reply.some((query) => query.includes("*@gmail.com"))).toBe(false);
  });

  it("de-duplicates domain queries across contacts on the same domain", () => {
    const q = buildJobQueries(["a@acme.com", "b@acme.com"], 120);
    const domainQueries = q.reply.filter((query) => query.includes("*@acme.com"));
    expect(domainQueries).toHaveLength(1);
  });

  it("returns empty query sets for no contacts", () => {
    const q = buildJobQueries([], 120);
    expect(q).toEqual({ sent: [], reply: [], bounce: [] });
  });
});
