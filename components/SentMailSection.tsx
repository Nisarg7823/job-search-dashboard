"use client";

import { useEffect, useState } from "react";
import { formatDisplayDate } from "@/lib/dates";

type SentRow = {
  id: string;
  date: string;
  to: string[];
  subject: string;
  status: "Replied" | "Bounced" | "Awaiting reply";
  threadUrl: string;
  company: string;
  role: string;
  tab: string;
};

const DAY_OPTIONS = [
  { value: 2, label: "Last 2 days" },
  { value: 7, label: "Last 7 days" },
  { value: 30, label: "Last 30 days" },
  { value: 120, label: "Last 120 days" },
];

const STATUS_STYLE: Record<SentRow["status"], string> = {
  Replied: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  Bounced: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
  "Awaiting reply": "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300",
};

export function SentMailSection() {
  const [days, setDays] = useState(7);
  const [rows, setRows] = useState<SentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    fetch(`/api/sent?days=${days}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "Failed to load sent mail");
        if (!cancelled) setRows(body.mails as SentRow[]);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [days]);

  const replied = rows?.filter((r) => r.status === "Replied").length ?? 0;
  const bounced = rows?.filter((r) => r.status === "Bounced").length ?? 0;

  return (
    <section>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">
          Sent mail (from Gmail){rows ? ` — ${rows.length}` : ""}
        </h2>
        <div className="flex items-center gap-3 text-xs text-neutral-500">
          {rows && (
            <span>
              {replied} replied · {bounced} bounced · {rows.length - replied - bounced} awaiting
            </span>
          )}
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded-md border border-neutral-200 px-2 py-1 text-xs dark:border-neutral-800 dark:bg-neutral-950"
          >
            {DAY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? (
        <p className="text-sm text-rose-600">{error}</p>
      ) : rows === null ? (
        <p className="text-sm text-neutral-500">Reading your Sent folder…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-neutral-500">No sent mail in this period.</p>
      ) : (
        <div className="max-h-[32rem] overflow-y-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white text-left text-xs text-neutral-500 dark:bg-neutral-950">
              <tr>
                <th className="px-3 py-2 font-normal">Sent</th>
                <th className="px-3 py-2 font-normal">To</th>
                <th className="px-3 py-2 font-normal">Company / Role</th>
                <th className="px-3 py-2 font-normal">Subject</th>
                <th className="px-3 py-2 font-normal">Status</th>
                <th className="px-3 py-2 font-normal">Thread</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-900">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {formatDisplayDate(new Date(r.date))}
                  </td>
                  <td className="px-3 py-2 text-neutral-500">{r.to.join(", ")}</td>
                  <td className="px-3 py-2">
                    {r.company ? (
                      <>
                        <span className="font-medium">{r.company}</span>
                        <span className="text-neutral-500"> — {r.role}</span>
                      </>
                    ) : (
                      <span className="text-neutral-400">not in sheet</span>
                    )}
                  </td>
                  <td className="max-w-xs truncate px-3 py-2 text-neutral-500">{r.subject}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[r.status]}`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <a
                      href={r.threadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 dark:text-blue-400"
                    >
                      Gmail ↗
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
