import { NextRequest, NextResponse } from "next/server";
import { AuthError, getAuthorizedClient } from "@/lib/google/auth";
import { getJobs } from "@/lib/jobs/cache";
import { attachRoles, getSentMail } from "@/lib/sync/sent";

const MAX_DAYS = 365;

export async function GET(request: NextRequest) {
  let client;
  try {
    client = getAuthorizedClient();
  } catch (err) {
    const message =
      err instanceof AuthError ? err.message : "Google sign-in expired — run `npm run auth`";
    return NextResponse.json({ error: message }, { status: 401 });
  }

  const params = request.nextUrl.searchParams;
  const days = Math.min(Math.max(Math.trunc(Number(params.get("days") ?? 7)) || 7, 1), MAX_DAYS);

  try {
    const [{ mails, fetchedAt }, { jobs }] = await Promise.all([
      getSentMail(client, days, { fresh: params.get("fresh") === "1" }),
      getJobs(client),
    ]);
    return NextResponse.json({
      mails: attachRoles(mails, jobs),
      count: mails.length,
      days,
      fetchedAt,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
