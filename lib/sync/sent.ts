import type { OAuth2Client } from "google-auth-library";
import {
  getMyEmail,
  getThreadMessages,
  searchMessageIds,
  getMessage,
  type FetchedMessage,
} from "../google/gmail";
import { env } from "../env";
import { isAutoReply } from "./auto-reply";
import { runInBatches } from "./batch";
import { threadUrl } from "./matcher";

export type SentStatus = "Replied" | "Bounced" | "Awaiting reply";

export type SentThreadMessage = Pick<
  FetchedMessage,
  "id" | "threadId" | "date" | "from" | "headers" | "subject"
>;

export type SentMail = {
  id: string;
  threadId: string;
  date: Date;
  to: string[];
  subject: string;
  status: SentStatus;
  threadUrl: string;
};

function isBounceSender(from: string): boolean {
  return from.startsWith("mailer-daemon@") || from.startsWith("postmaster@");
}

/** Replied (a real human message after mine) beats Bounced beats Awaiting reply. */
export function classifyThread(
  sent: SentThreadMessage,
  thread: SentThreadMessage[],
  myEmail: string,
): SentStatus {
  const me = myEmail.toLowerCase();
  let bounced = false;
  for (const m of thread) {
    if (m.id === sent.id || m.date.getTime() <= sent.date.getTime()) continue;
    const from = m.from.toLowerCase();
    if (from === me) continue;
    if (isBounceSender(from)) {
      bounced = true;
      continue;
    }
    if (isAutoReply({ headers: m.headers, subject: m.subject })) continue;
    return "Replied";
  }
  return bounced ? "Bounced" : "Awaiting reply";
}

export type RoleRef = { company: string; role: string; tab?: string; contactEmails: string[] };

/** Adds company / role / tab to each mail, by matching any recipient to a row's contact email. */
export function attachRoles<T extends { to: string[] }>(
  mails: T[],
  jobs: RoleRef[],
): (T & { company: string; role: string; tab: string })[] {
  const byEmail = new Map<string, RoleRef>();
  for (const job of jobs) {
    for (const email of job.contactEmails) if (!byEmail.has(email)) byEmail.set(email, job);
  }
  return mails.map((mail) => {
    const job = mail.to.map((e) => byEmail.get(e)).find(Boolean);
    return { ...mail, company: job?.company ?? "", role: job?.role ?? "", tab: job?.tab ?? "" };
  });
}

type CacheEntry = { fetchedAt: number; mails: SentMail[] };
const CACHE_TTL_MS = 5 * 60_000;
const cache = new Map<number, CacheEntry>();

export function clearSentCache(): void {
  cache.clear();
}

/** Every mail in the Sent folder for the last `days` days, with its thread's reply status. */
export async function getSentMail(
  auth: OAuth2Client,
  days: number,
  options: { fresh?: boolean } = {},
): Promise<{ mails: SentMail[]; fetchedAt: string }> {
  const hit = cache.get(days);
  if (!options.fresh && hit && Date.now() - hit.fetchedAt < CACHE_TTL_MS) {
    return { mails: hit.mails, fetchedAt: new Date(hit.fetchedAt).toISOString() };
  }

  const me = (env.myEmail || (await getMyEmail(auth))).toLowerCase();
  const ids = await searchMessageIds(auth, `in:sent newer_than:${days}d`);

  const sentMessages: FetchedMessage[] = [];
  await runInBatches(ids, 10, async (id) => {
    sentMessages.push(await getMessage(auth, id));
  });

  const threadIds = [...new Set(sentMessages.map((m) => m.threadId))];
  const threads = new Map<string, FetchedMessage[]>();
  await runInBatches(threadIds, 10, async (threadId) => {
    threads.set(threadId, await getThreadMessages(auth, threadId));
  });

  const mails: SentMail[] = sentMessages
    .map((m) => ({
      id: m.id,
      threadId: m.threadId,
      date: m.date,
      to: m.to.filter((address) => address !== me),
      subject: m.subject,
      status: classifyThread(m, threads.get(m.threadId) ?? [m], me),
      threadUrl: threadUrl(m.threadId),
    }))
    .filter((m) => m.to.length > 0)
    .sort((a, b) => b.date.getTime() - a.date.getTime());

  const fetchedAt = Date.now();
  cache.set(days, { fetchedAt, mails });
  return { mails, fetchedAt: new Date(fetchedAt).toISOString() };
}
