import { NextRequest, NextResponse } from "next/server";
import { AuthError, getAuthorizedClient } from "@/lib/google/auth";
import { getJobs } from "@/lib/jobs/cache";
import { computeBreakdown, computeDailySeries, computeMetrics, type BreakdownField } from "@/lib/jobs/metrics";
import { previousEqualRange, resolveNamedRange, type NamedRange } from "@/lib/jobs/range";
import { parseFlexibleDate } from "@/lib/dates";

const NAMED_RANGES: NamedRange[] = ["today", "yesterday", "thisWeek", "last7", "last30", "allTime"];
const BREAKDOWN_FIELDS: BreakdownField[] = ["fit", "track", "source", "workMode", "employmentType"];

export async function GET(request: NextRequest) {
  let client;
  try {
    client = getAuthorizedClient();
  } catch (err) {
    const message = err instanceof AuthError ? err.message : "Google sign-in expired — run `npm run auth`";
    return NextResponse.json({ error: message }, { status: 401 });
  }

  const params = request.nextUrl.searchParams;
  const now = new Date();

  const rangeParam = params.get("range") ?? "last30";
  let range;
  if (rangeParam === "custom") {
    const from = parseFlexibleDate(params.get("from"));
    const to = parseFlexibleDate(params.get("to"));
    if (!from || !to) {
      return NextResponse.json({ error: "custom range requires valid from and to dates" }, { status: 400 });
    }
    range = { start: from, end: new Date(to.getTime() + 86_400_000) };
  } else if (NAMED_RANGES.includes(rangeParam as NamedRange)) {
    range = resolveNamedRange(rangeParam as NamedRange, now);
  } else {
    return NextResponse.json({ error: `Unknown range "${rangeParam}"` }, { status: 400 });
  }

  try {
    const { jobs, fetchedAt } = await getJobs(client, { fresh: params.get("fresh") === "1" });

    const current = computeMetrics(jobs, range, now);
    const previous = computeMetrics(jobs, previousEqualRange(range), now);
    const dailySeries = computeDailySeries(jobs, 30, now);
    const breakdowns = Object.fromEntries(BREAKDOWN_FIELDS.map((f) => [f, computeBreakdown(jobs, f)]));

    return NextResponse.json({ current, previous, dailySeries, breakdowns, fetchedAt });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
