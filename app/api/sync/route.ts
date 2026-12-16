import { NextResponse } from "next/server";
import { AuthError, getAuthorizedClient } from "@/lib/google/auth";
import { runSync } from "@/lib/sync/run";
import { clearJobsCache } from "@/lib/jobs/cache";

export async function POST() {
  let client;
  try {
    client = getAuthorizedClient();
  } catch (err) {
    const message = err instanceof AuthError ? err.message : "Google sign-in expired — run `npm run auth`";
    return NextResponse.json({ error: message }, { status: 401 });
  }

  try {
    const summary = await runSync(client);
    clearJobsCache();
    return NextResponse.json(summary);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
