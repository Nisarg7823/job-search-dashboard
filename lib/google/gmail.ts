import { google, gmail_v1 } from "googleapis";
import type { OAuth2Client } from "google-auth-library";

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
