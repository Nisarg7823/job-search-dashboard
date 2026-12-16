"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDays, istDateKey, parseFlexibleDate } from "@/lib/dates";
import { parseClientJob, type JobDTO } from "@/lib/client/job";
import type { Job } from "@/lib/jobs/parse";

function List({ title, jobs }: { title: string; jobs: Job[] }) {
  return (
    <div>
      <h2 className="mb-2 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
        {title} ({jobs.length})
      </h2>
      {jobs.length === 0 ? (
        <p className="text-sm text-neutral-500">Nothing here.</p>
      ) : (
        <ul className="divide-y divide-neutral-100 dark:divide-neutral-900">
          {jobs.map((j) => (
            <li key={`${j.tab}:${j.rowIndex}`} className="py-2 text-sm">
              {j.link ? (
                <a href={j.link} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">
                  {j.company}
                </a>
              ) : (
                <span className="font-medium">{j.company}</span>
              )}
              <span className="text-neutral-500"> — {j.role}</span>
              <span className="ml-2 text-xs text-neutral-400">
                {j.fit || "—"} · {j.contactEmails[0] ?? "no contact"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function DayView({ date }: { date: string }) {
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/jobs")
      .then((res) => res.json())
      .then((body) => {
        if (body.error) throw new Error(body.error);
        setJobs((body.jobs as JobDTO[]).map(parseClientJob));
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  if (error) {
    return <p className="p-8 text-center text-sm text-rose-600">{error}</p>;
  }

  const dayStart = parseFlexibleDate(date);
  if (!dayStart) {
    return <p className="p-8 text-center text-sm text-rose-600">Invalid date: {date}</p>;
  }

  const prevKey = istDateKey(addDays(dayStart, -1));
  const nextKey = istDateKey(addDays(dayStart, 1));

  if (!jobs) {
    return <p className="p-8 text-center text-sm text-neutral-500">Loading…</p>;
  }

  const inDay = (d: Date | null) => !!d && istDateKey(d) === date;
  const added = jobs.filter((j) => inDay(j.dateAdded));
  const emailed = jobs.filter((j) => inDay(j.emailedOn));
  const applied = jobs.filter((j) => inDay(j.appliedOn));
  const replied = jobs.filter((j) => inDay(j.repliedOn));

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
      <header className="mb-6 flex items-center justify-between">
        <button onClick={() => router.push(`/day/${prevKey}`)} className="text-sm text-neutral-500 hover:underline">
          ← {prevKey}
        </button>
        <h1 className="text-lg font-semibold">{date}</h1>
        <button onClick={() => router.push(`/day/${nextKey}`)} className="text-sm text-neutral-500 hover:underline">
          {nextKey} →
        </button>
      </header>

      <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
        <List title="Added" jobs={added} />
        <List title="Emailed" jobs={emailed} />
        <List title="Applied" jobs={applied} />
        <List title="Replied" jobs={replied} />
      </div>

      <div className="mt-10 text-center">
        <Link href="/" className="text-xs text-neutral-400 hover:underline">
          ← Back to dashboard
        </Link>
      </div>
    </div>
  );
}
