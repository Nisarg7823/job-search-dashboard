import { NextRequest, NextResponse } from "next/server";
import { AuthError, getAuthorizedClient } from "@/lib/google/auth";
import { getJobs } from "@/lib/jobs/cache";

export async function GET(request: NextRequest) {
  let client;
  try {
    client = getAuthorizedClient();
  } catch (err) {
    const message = err instanceof AuthError ? err.message : "Google sign-in expired — run `npm run auth`";
    return NextResponse.json({ error: message }, { status: 401 });
  }

  const fresh = request.nextUrl.searchParams.get("fresh") === "1";

  try {
    const { jobs, warnings, fetchedAt, cached } = await getJobs(client, { fresh });
    return NextResponse.json({ jobs, count: jobs.length, warnings, fetchedAt, cached });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
