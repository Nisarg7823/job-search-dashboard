"use client";

import { formatDistanceToNow } from "date-fns";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatDisplayDate } from "@/lib/dates";
import { parseClientJob, type JobDTO } from "@/lib/client/job";
import type { Job } from "@/lib/jobs/parse";
import {
  isUntouchedGood,
  UNTOUCHED_MAX_AGE_DAYS,
  type Breakdown,
  type BreakdownField,
  type Metrics,
} from "@/lib/jobs/metrics";
import type { NamedRange } from "@/lib/jobs/range";
import { AllRolesTable } from "./AllRolesTable";
import { CopyFollowUpButton } from "./CopyFollowUpButton";
import { DailyActivityChart } from "./DailyActivityChart";
import { KpiCard } from "./KpiCard";
import { SentMailSection } from "./SentMailSection";
import { SyncButton } from "./SyncButton";
import { ThemeToggle } from "./ThemeToggle";

type StatsResponse = {
  current: Metrics;
  previous: Metrics;
  dailySeries: { date: string; added: number; emailed: number; applied: number; replied: number }[];
  breakdowns: Record<BreakdownField, Breakdown[]>;
};

type TabId = "overview" | "replies" | "untouched" | "breakdowns" | "all";
const TAB_IDS: TabId[] = ["overview", "replies", "untouched", "breakdowns", "all"];

const RANGE_OPTIONS: { value: NamedRange; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "thisWeek", label: "This week" },
  { value: "last7", label: "Last 7 days" },
  { value: "last30", label: "Last 30 days" },
  { value: "allTime", label: "All time" },
];

function RoleLink({ job }: { job: Job }) {
  const inner = (
    <>
      <span className="font-medium">{job.company}</span>
      <span className="text-neutral-500"> — {job.role}</span>
    </>
  );
  return job.link ? (
    <a href={job.link} target="_blank" rel="noopener noreferrer" className="hover:underline">
      {inner}
    </a>
  ) : (
    inner
  );
}

export function DashboardClient() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [range, setRange] = useState<NamedRange>("last30");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTabState] = useState<TabId>("overview");

  useEffect(() => {
    const fromHash = window.location.hash.replace("#", "") as TabId;
    if (TAB_IDS.includes(fromHash)) setTabState(fromHash);
  }, []);

  const setTab = useCallback((next: TabId) => {
    setTabState(next);
    window.history.replaceState(null, "", `#${next}`);
  }, []);

  const loadJobs = useCallback(async (fresh = false) => {
    const res = await fetch(`/api/jobs${fresh ? "?fresh=1" : ""}`);
    const body = await res.json();
    if (!res.ok) throw new Error(body.error ?? "Failed to load jobs");
    setJobs((body.jobs as JobDTO[]).map(parseClientJob));
  }, []);

  const loadStats = useCallback(async (r: NamedRange) => {
    const res = await fetch(`/api/stats?range=${r}`);
    const body = await res.json();
    if (!res.ok) throw new Error(body.error ?? "Failed to load stats");
    setStats(body as StatsResponse);
  }, []);

  useEffect(() => {
    setLoading(true);
    setError(null);
    Promise.all([loadJobs(), loadStats(range)])
      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoading(false));
  }, [loadJobs, loadStats, range]);

  const today = useMemo(() => new Date(), []);

  useEffect(() => {
    const id = setInterval(() => {
      loadJobs(true)
        .then(() => loadStats(range))
        .catch(() => {});
    }, 2 * 60_000);
    return () => clearInterval(id);
  }, [loadJobs, loadStats, range]);

  const lastSyncedAt = useMemo(() => {
    if (!jobs) return null;
    const timestamps = jobs
      .map((j) => (j.lastSynced ? new Date(j.lastSynced).getTime() : NaN))
      .filter((t) => !Number.isNaN(t));
    return timestamps.length > 0 ? new Date(Math.max(...timestamps)) : null;
  }, [jobs]);

  const SYNC_STALE_AFTER_MS = 26 * 60 * 60 * 1000;
  const syncIsStale =
    jobs !== null &&
    (!lastSyncedAt || today.getTime() - lastSyncedAt.getTime() > SYNC_STALE_AFTER_MS);

  const followUpsDue = useMemo(() => {
    if (!jobs) return [];
    return jobs
      .filter(
        (j) =>
          j.status === "Emailed" && j.followUpDue && j.followUpDue.getTime() <= today.getTime(),
      )
      .sort((a, b) => (a.followUpDue?.getTime() ?? 0) - (b.followUpDue?.getTime() ?? 0));
  }, [jobs, today]);

  const recentReplies = useMemo(() => {
    if (!jobs) return [];
    return jobs
      .filter((j) => j.repliedOn)
      .sort((a, b) => (b.repliedOn?.getTime() ?? 0) - (a.repliedOn?.getTime() ?? 0))
      .slice(0, 50);
  }, [jobs]);

  const untouchedGood = useMemo(() => {
    if (!jobs) return [];
    return jobs
      .filter((j) => isUntouchedGood(j, today))
      .sort((a, b) => {
        if (a.fit !== b.fit) return a.fit === "Strong" ? -1 : 1;
        return (b.dateAdded?.getTime() ?? 0) - (a.dateAdded?.getTime() ?? 0);
      });
  }, [jobs, today]);

  const tabs: { id: TabId; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "replies", label: `Recent replies${jobs ? ` (${recentReplies.length})` : ""}` },
    { id: "untouched", label: `Untouched good roles${jobs ? ` (${untouchedGood.length})` : ""}` },
    { id: "breakdowns", label: "Breakdowns" },
    { id: "all", label: `All roles${jobs ? ` (${jobs.length})` : ""}` },
  ];

  if (error) {
    return (
      <div className="mx-auto max-w-lg p-8 text-center">
        <p className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-300">
          {error}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Job Search</h1>
          <p className="flex items-center gap-2 text-xs text-neutral-500">
            <span>
              {lastSyncedAt
                ? `Last synced ${formatDistanceToNow(lastSyncedAt, { addSuffix: true })}`
                : jobs
                  ? "Never synced"
                  : "Loading…"}
            </span>
            {syncIsStale && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                Sync is stale — run Sync now
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as NamedRange)}
            className="rounded-md border border-neutral-200 px-2 py-1.5 text-sm dark:border-neutral-800 dark:bg-neutral-950"
          >
            {RANGE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <SyncButton onDone={() => loadJobs(true).then(() => loadStats(range))} />
          <ThemeToggle />
        </div>
      </header>

      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-neutral-200 dark:border-neutral-800">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`border-b-2 px-3 py-2 text-sm whitespace-nowrap ${
              tab === t.id
                ? "border-neutral-900 font-medium text-neutral-900 dark:border-neutral-100 dark:text-neutral-100"
                : "border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {loading && !jobs ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-lg bg-neutral-100 dark:bg-neutral-900"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-8">
          {tab === "overview" && (
            <>
              {stats && (
                <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  <KpiCardGroup current={stats.current} previous={stats.previous} />
                </section>
              )}

              <section>
                <h2 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
                  Follow-ups due
                </h2>
                {followUpsDue.length === 0 ? (
                  <p className="text-sm text-neutral-500">No follow-ups due today.</p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-neutral-200 text-left text-neutral-500 dark:border-neutral-800">
                          <th className="px-3 py-2 font-medium">Company / Role</th>
                          <th className="px-3 py-2 font-medium">Contact</th>
                          <th className="px-3 py-2 font-medium">Emailed On</th>
                          <th className="px-3 py-2 font-medium">Days since</th>
                          <th className="px-3 py-2 font-medium">Due</th>
                          <th className="px-3 py-2 font-medium">Links</th>
                          <th className="px-3 py-2 font-medium" />
                        </tr>
                      </thead>
                      <tbody>
                        {followUpsDue.map((j) => {
                          const daysSince = j.emailedOn
                            ? Math.round((today.getTime() - j.emailedOn.getTime()) / 86_400_000)
                            : null;
                          const overdue = j.followUpDue
                            ? j.followUpDue.getTime() < today.getTime()
                            : false;
                          return (
                            <tr
                              key={`${j.tab}:${j.rowIndex}`}
                              className="border-b border-neutral-100 dark:border-neutral-900"
                            >
                              <td className="px-3 py-2">
                                <RoleLink job={j} />
                              </td>
                              <td className="px-3 py-2">{j.contactEmails[0] ?? "—"}</td>
                              <td className="px-3 py-2">
                                {j.emailedOn ? formatDisplayDate(j.emailedOn) : "—"}
                              </td>
                              <td className="px-3 py-2">{daysSince ?? "—"}</td>
                              <td
                                className={`px-3 py-2 ${overdue ? "font-medium text-rose-600 dark:text-rose-400" : ""}`}
                              >
                                {j.followUpDue ? formatDisplayDate(j.followUpDue) : "—"}
                              </td>
                              <td className="px-3 py-2">
                                {j.gmailThread && (
                                  <a
                                    href={j.gmailThread}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-600 dark:text-blue-400"
                                  >
                                    Gmail ↗
                                  </a>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                <CopyFollowUpButton
                                  role={j.role}
                                  company={j.company}
                                  link={j.link}
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section>
                <h2 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
                  Daily activity
                </h2>
                {stats && <DailyActivityChart data={stats.dailySeries} />}
              </section>

              <SentMailSection />
            </>
          )}

          {tab === "replies" && (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
                Recent replies
              </h2>
              {recentReplies.length === 0 ? (
                <p className="text-sm text-neutral-500">No replies yet.</p>
              ) : (
                <ul className="divide-y divide-neutral-100 dark:divide-neutral-900">
                  {recentReplies.map((j) => {
                    const days =
                      j.emailedOn && j.repliedOn
                        ? Math.round((j.repliedOn.getTime() - j.emailedOn.getTime()) / 86_400_000)
                        : null;
                    return (
                      <li
                        key={`${j.tab}:${j.rowIndex}`}
                        className="flex items-center justify-between gap-2 py-2 text-sm"
                      >
                        <RoleLink job={j} />
                        <span className="shrink-0 text-xs text-neutral-500">
                          {j.repliedOn ? formatDisplayDate(j.repliedOn) : ""} ·{" "}
                          {days != null ? `${days}d` : ""} · {j.status}
                          {j.gmailThread && (
                            <>
                              {" "}
                              ·{" "}
                              <a
                                href={j.gmailThread}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 dark:text-blue-400"
                              >
                                Gmail ↗
                              </a>
                            </>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {tab === "untouched" && (
            <section>
              <h2 className="mb-1 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
                Untouched good roles
              </h2>
              <p className="mb-2 text-xs text-neutral-500">
                Strong or Good fit, added in the last {UNTOUCHED_MAX_AGE_DAYS} days, not emailed or
                applied yet.
              </p>
              {untouchedGood.length === 0 ? (
                <p className="text-sm text-neutral-500">
                  Nothing fresh and good-fit left untouched.
                </p>
              ) : (
                <ul className="divide-y divide-neutral-100 dark:divide-neutral-900">
                  {untouchedGood.map((j) => (
                    <li
                      key={`${j.tab}:${j.rowIndex}`}
                      className="flex items-center justify-between gap-2 py-2 text-sm"
                    >
                      <RoleLink job={j} />
                      <span className="shrink-0 text-xs text-neutral-500">
                        {j.fit} · added {j.dateAdded ? formatDisplayDate(j.dateAdded) : "—"} ·{" "}
                        {j.contactEmails.length > 0 ? "has contact" : "no contact"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {tab === "breakdowns" && stats && (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
                Breakdowns
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {(["fit", "track", "source", "workMode", "employmentType"] as const).map(
                  (field) => (
                    <BreakdownTable key={field} title={field} rows={stats.breakdowns[field]} />
                  ),
                )}
              </div>
            </section>
          )}

          {tab === "all" && (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
                All roles
              </h2>
              {jobs && <AllRolesTable jobs={jobs} />}
            </section>
          )}
        </div>
      )}

      <footer className="mt-10 text-center text-xs text-neutral-400">
        <Link href="/" className="hover:underline">
          Job Search Dashboard
        </Link>
      </footer>
    </div>
  );
}

function KpiCardGroup({ current, previous }: { current: Metrics; previous: Metrics }) {
  return (
    <>
      <KpiCard label="Added" value={current.added} delta={current.added - previous.added} />
      <KpiCard label="Emailed" value={current.emailed} delta={current.emailed - previous.emailed} />
      <KpiCard label="Applied" value={current.applied} delta={current.applied - previous.applied} />
      <KpiCard label="Replied" value={current.replied} delta={current.replied - previous.replied} />
      <KpiCard label="Bounced" value={current.bounced} delta={current.bounced - previous.bounced} />
      <KpiCard
        label="Reply rate"
        value={current.replyRate}
        delta={current.replyRate - previous.replyRate}
        suffix="%"
      />
    </>
  );
}

function BreakdownTable({ title, rows }: { title: string; rows: Breakdown[] }) {
  const sorted = [...rows].sort((a, b) => b.count - a.count).slice(0, 8);
  const label =
    title === "workMode"
      ? "Work Mode"
      : title === "employmentType"
        ? "Employment type"
        : title[0].toUpperCase() + title.slice(1);
  return (
    <div className="rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
      <h3 className="mb-2 text-xs font-medium text-neutral-500">{label}</h3>
      <table className="w-full text-xs">
        <tbody>
          {sorted.map((r) => (
            <tr key={r.key}>
              <td className="py-0.5 pr-2">{r.key}</td>
              <td className="py-0.5 pr-2 text-right text-neutral-500">{r.count}</td>
              <td className="py-0.5 text-right text-neutral-400">{r.replyRate}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
