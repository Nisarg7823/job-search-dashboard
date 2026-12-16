import { describe, expect, it } from "vitest";
import { parseAddressList } from "@/lib/sync/addresses";
import { attachRoles, classifyThread, type SentThreadMessage } from "@/lib/sync/sent";

const ME = "me@gmail.com";

function msg(over: Partial<SentThreadMessage> & { id: string }): SentThreadMessage {
  return {
    threadId: "t1",
    date: new Date("2026-12-15T10:00:00Z"),
    from: ME,
    headers: {},
    subject: "Hello",
    ...over,
  };
}

describe("parseAddressList", () => {
  it("extracts lowercased addresses from display-name and bare forms", () => {
    expect(parseAddressList('Anamika P <Anamika.P@Zecdata.com>, "Doe, J" <j@x.io>, bare@y.com')).toEqual([
      "anamika.p@zecdata.com",
      "j@x.io",
      "bare@y.com",
    ]);
  });
  it("returns [] for empty input", () => {
    expect(parseAddressList("")).toEqual([]);
  });
});

describe("classifyThread", () => {
  const sent = msg({ id: "s1" });

  it("is Awaiting reply when only my messages are in the thread", () => {
    expect(classifyThread(sent, [sent], ME)).toBe("Awaiting reply");
  });

  it("is Replied for a later message from someone else", () => {
    const reply = msg({ id: "r1", from: "hr@co.com", date: new Date("2026-12-16T09:00:00Z") });
    expect(classifyThread(sent, [sent, reply], ME)).toBe("Replied");
  });

  it("ignores auto-replies", () => {
    const auto = msg({
      id: "a1",
      from: "hr@co.com",
      date: new Date("2026-12-15T10:01:00Z"),
      headers: { "auto-submitted": "auto-replied" },
    });
    expect(classifyThread(sent, [sent, auto], ME)).toBe("Awaiting reply");
  });

  it("is Bounced for a mailer-daemon message", () => {
    const bounce = msg({ id: "b1", from: "mailer-daemon@googlemail.com", date: new Date("2026-12-15T10:00:30Z") });
    expect(classifyThread(sent, [sent, bounce], ME)).toBe("Bounced");
  });

  it("prefers Replied when both a bounce and a real reply exist", () => {
    const bounce = msg({ id: "b1", from: "postmaster@co.com", date: new Date("2026-12-15T10:00:30Z") });
    const reply = msg({ id: "r1", from: "hr@co.com", date: new Date("2026-12-16T09:00:00Z") });
    expect(classifyThread(sent, [sent, bounce, reply], ME)).toBe("Replied");
  });

  it("ignores messages dated before my sent mail", () => {
    const earlier = msg({ id: "e1", from: "hr@co.com", date: new Date("2026-12-10T10:00:00Z") });
    expect(classifyThread(sent, [earlier, sent], ME)).toBe("Awaiting reply");
  });
});

describe("attachRoles", () => {
  const jobs = [
    { company: "Zecdata", role: "Full Stack", tab: "December", contactEmails: ["anamika.p@zecdata.com"] },
    { company: "Other", role: "SDE", tab: "Jobs", contactEmails: ["x@other.com"] },
  ];

  it("matches by recipient address", () => {
    const [m] = attachRoles([{ to: ["anamika.p@zecdata.com"] }], jobs);
    expect(m).toMatchObject({ company: "Zecdata", role: "Full Stack", tab: "December" });
  });

  it("leaves company empty when no row has that address", () => {
    const [m] = attachRoles([{ to: ["nobody@nowhere.com"] }], jobs);
    expect(m.company).toBe("");
  });
});
