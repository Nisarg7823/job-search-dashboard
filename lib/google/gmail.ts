import { google, gmail_v1 } from "googleapis";
import type { OAuth2Client } from "google-auth-library";
import { parseAddressList } from "../sync/addresses";
import { withBackoff } from "./retry";

export function getGmailClient(auth: OAuth2Client): gmail_v1.Gmail {
  return google.gmail({ version: "v1", auth });
}

/** Confirms Gmail read-only access works and returns the signed-in address. */
export async function checkGmailReachable(
  auth: OAuth2Client,
): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  try {
    const gmail = getGmailClient(auth);
    const res = await gmail.users.getProfile({ userId: "me" });
    return { ok: true, email: res.data.emailAddress ?? "" };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function getMyEmail(auth: OAuth2Client): Promise<string> {
  const gmail = getGmailClient(auth);
  const res = await withBackoff(() => gmail.users.getProfile({ userId: "me" }));
  return (res.data.emailAddress ?? "").toLowerCase();
}

export type FetchedMessage = {
  id: string;
  threadId: string;
  date: Date;
  from: string;
  to: string[];
  headers: Record<string, string>;
  subject: string;
  bodySnippet: string;
};

function headerMap(headers: gmail_v1.Schema$MessagePartHeader[] | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  for (const h of headers ?? []) {
    if (h.name) map[h.name.toLowerCase()] = h.value ?? "";
  }
  return map;
}

function extractEmailAddress(headerValue: string): string {
  const match = /<([^>]+)>/.exec(headerValue);
  const raw = match ? match[1] : headerValue;
  return raw.trim().toLowerCase();
}

function decodeBase64Url(data: string): string {
  const normalized = data.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(normalized, "base64").toString("utf8");
}

function findPlainTextBody(part: gmail_v1.Schema$MessagePart | undefined): string {
  if (!part) return "";
  if (part.mimeType === "text/plain" && part.body?.data) {
    return decodeBase64Url(part.body.data);
  }
  for (const child of part.parts ?? []) {
    const found = findPlainTextBody(child);
    if (found) return found;
  }
  if (!part.parts && part.body?.data) {
    return decodeBase64Url(part.body.data);
  }
  return "";
}

function toFetchedMessage(message: gmail_v1.Schema$Message): FetchedMessage {
  const headers = headerMap(message.payload?.headers);
  const internalDate = message.internalDate ? Number(message.internalDate) : Date.now();
  const bodySnippet = findPlainTextBody(message.payload).slice(0, 2000) || message.snippet || "";
  return {
    id: message.id ?? "",
    threadId: message.threadId ?? "",
    date: new Date(internalDate),
    from: extractEmailAddress(headers["from"] ?? ""),
    to: parseAddressList(`${headers["to"] ?? ""}, ${headers["cc"] ?? ""}`),
    headers,
    subject: headers["subject"] ?? "",
    bodySnippet,
  };
}

/** Returns message IDs matching a Gmail search query, following pagination. */
export async function searchMessageIds(auth: OAuth2Client, query: string): Promise<string[]> {
  const gmail = getGmailClient(auth);
  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const res = await withBackoff(() => gmail.users.messages.list({ userId: "me", q: query, pageToken, maxResults: 100 }));
    for (const m of res.data.messages ?? []) {
      if (m.id) ids.push(m.id);
    }
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);
  return ids;
}

export async function getMessage(auth: OAuth2Client, id: string): Promise<FetchedMessage> {
  const gmail = getGmailClient(auth);
  const res = await withBackoff(() => gmail.users.messages.get({ userId: "me", id, format: "full" }));
  return toFetchedMessage(res.data);
}

/** All messages in a thread, for catching replies from addresses the text queries didn't anticipate. */
export async function getThreadMessages(auth: OAuth2Client, threadId: string): Promise<FetchedMessage[]> {
  const gmail = getGmailClient(auth);
  const res = await withBackoff(() => gmail.users.threads.get({ userId: "me", id: threadId, format: "full" }));
  return (res.data.messages ?? []).map(toFetchedMessage);
}
