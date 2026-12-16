import type { OAuth2Client } from "google-auth-library";
import { getMessage, getThreadMessages, searchMessageIds, type FetchedMessage } from "../google/gmail";
import { isAutoReply } from "./auto-reply";
import { buildJobQueries } from "./queries";
import type { ContactEvidence, GmailMessage, JobEvidence } from "./matcher";

function toGmailMessage(m: FetchedMessage): GmailMessage {
  return {
    id: m.id,
    threadId: m.threadId,
    date: m.date,
    from: m.from,
    isAutoReply: isAutoReply({ headers: m.headers, subject: m.subject }),
    bodySnippet: m.bodySnippet,
  };
}

/** Fetches full message detail, using the seen-cache when available (`.cache/gmail-seen.json`). */
async function getCachedMessage(
  auth: OAuth2Client,
  id: string,
  seenCache: Map<string, GmailMessage>,
): Promise<GmailMessage> {
  const cached = seenCache.get(id);
  if (cached) return cached;
  const message = toGmailMessage(await getMessage(auth, id));
  seenCache.set(id, message);
  return message;
}

/** Fetches Gmail evidence for one job's contact emails (§3.1–3.3), ready for `matchJob`. */
export async function fetchEvidenceForJob(
  auth: OAuth2Client,
  contactEmails: string[],
  myEmailLower: string,
  lookbackDays: number,
  seenCache: Map<string, GmailMessage>,
): Promise<JobEvidence> {
  const queries = buildJobQueries(contactEmails, lookbackDays);

  const contacts: ContactEvidence[] = [];
  const threadIdsFromSent = new Set<string>();

  for (let i = 0; i < contactEmails.length; i++) {
    const email = contactEmails[i];

    const sentIds = await searchMessageIds(auth, queries.sent[i]);
    const sent = await Promise.all(sentIds.map((id) => getCachedMessage(auth, id, seenCache)));
    sent.forEach((m) => threadIdsFromSent.add(m.threadId));

    const bounceIds = await searchMessageIds(auth, queries.bounce[i]);

    contacts.push({ email, sent, bounced: bounceIds.length > 0 });
  }

  const repliesById = new Map<string, GmailMessage>();

  for (const threadId of threadIdsFromSent) {
    const threadMessages = await getThreadMessages(auth, threadId);
    for (const m of threadMessages) {
      if (m.from.toLowerCase() === myEmailLower) continue;
      const message = toGmailMessage(m);
      repliesById.set(m.id, message);
      seenCache.set(m.id, message);
    }
  }

  for (const query of queries.reply) {
    const ids = await searchMessageIds(auth, query);
    for (const id of ids) {
      if (repliesById.has(id)) continue;
      const message = await getCachedMessage(auth, id, seenCache);
      if (message.from.toLowerCase() === myEmailLower) continue;
      repliesById.set(id, message);
    }
  }

  return { contacts, replies: [...repliesById.values()] };
}
