import { describe, expect, it } from "vitest";
import { isFreeMailDomain } from "@/lib/sync/free-mail";
import { isAutoReply } from "@/lib/sync/auto-reply";
import { detectRejection } from "@/lib/sync/rejection";

describe("isFreeMailDomain", () => {
  it.each([
    "gmail.com",
    "yahoo.com",
    "yahoo.co.in",
    "outlook.com",
    "hotmail.com",
    "icloud.com",
    "proton.me",
    "rediffmail.com",
  ])("treats %s as free mail", (domain) => {
    expect(isFreeMailDomain(domain)).toBe(true);
  });

  it("is case-insensitive", () => {
    expect(isFreeMailDomain("GMAIL.COM")).toBe(true);
  });

  it("does not treat a company domain as free mail", () => {
    expect(isFreeMailDomain("acme.com")).toBe(false);
  });
});

describe("isAutoReply", () => {
  it("flags Auto-Submitted header not equal to no", () => {
    expect(isAutoReply({ headers: { "auto-submitted": "auto-replied" }, subject: "Re: hi" })).toBe(true);
  });

  it("does not flag Auto-Submitted: no", () => {
    expect(isAutoReply({ headers: { "auto-submitted": "no" }, subject: "Re: hi" })).toBe(false);
  });

  it("flags X-Autoreply / X-Autorespond headers", () => {
    expect(isAutoReply({ headers: { "x-autoreply": "yes" }, subject: "hi" })).toBe(true);
    expect(isAutoReply({ headers: { "x-autorespond": "yes" }, subject: "hi" })).toBe(true);
  });

  it("flags bulk/auto_reply/list Precedence", () => {
    expect(isAutoReply({ headers: { precedence: "bulk" }, subject: "hi" })).toBe(true);
    expect(isAutoReply({ headers: { precedence: "auto_reply" }, subject: "hi" })).toBe(true);
    expect(isAutoReply({ headers: { precedence: "list" }, subject: "hi" })).toBe(true);
  });

  it("flags common auto-reply subject prefixes", () => {
    expect(isAutoReply({ headers: {}, subject: "Automatic reply: out today" })).toBe(true);
    expect(isAutoReply({ headers: {}, subject: "Auto: I'm away" })).toBe(true);
    expect(isAutoReply({ headers: {}, subject: "Out of office" })).toBe(true);
    expect(isAutoReply({ headers: {}, subject: "OOO until Monday" })).toBe(true);
  });

  it("does not flag a normal reply", () => {
    expect(isAutoReply({ headers: {}, subject: "Re: Application for SDE role" })).toBe(false);
  });
});

describe("detectRejection", () => {
  it.each([
    "Unfortunately, we will not be moving forward.",
    "We have decided to proceed with other candidates.",
    "The position has been filled.",
  ])("detects a rejection phrase in %j", (body) => {
    expect(detectRejection(body)).not.toBeNull();
  });

  it("returns null when no rejection phrase is present", () => {
    expect(detectRejection("Thanks for applying, let's schedule a call.")).toBeNull();
  });

  it("only scans the first 2000 characters", () => {
    const padding = "x".repeat(2000);
    expect(detectRejection(`${padding}unfortunately not moving forward`)).toBeNull();
  });
});
