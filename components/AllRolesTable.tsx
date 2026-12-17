"use client";

import { useMemo, useState } from "react";
import { formatDisplayDate } from "@/lib/dates";
import {
  AGE_OPTIONS,
  facetValue,
  matchesAge,
  type AgeFilter,
  type BreakdownField,
} from "@/lib/jobs/metrics";
import { NOT_STATED } from "@/lib/jobs/normalize";
import type { Job } from "@/lib/jobs/parse";

const PAGE_SIZE = 50;

type SortKey = "company" | "role" | "dateAdded" | "status" | "fit";

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function toCsv(jobs: Job[]): string {
  const headers = [
    "Company",
    "Role",
    "Track",
    "Location",
    "Fit",
    "Status",
    "Source",
    "Date Added",
    "Link",
  ];
  const lines = [headers.join(",")];
  for (const j of jobs) {
    lines.push(
      [
        j.company,
        j.role,
        j.track,
        j.location,
        j.fit,
        j.status,
        j.source,
        j.dateAdded ? formatDisplayDate(j.dateAdded) : "",
        j.link ?? "",
      ]
        .map((v) => csvEscape(String(v)))
        .join(","),
    );
  }
  return lines.join("\n");
}

/** Distinct grouped values, most common first, with "Not stated" last. */
function sortedFacet(jobs: Job[], field: BreakdownField): string[] {
  const counts = new Map<string, number>();
  for (const j of jobs) {
    const v = facetValue(j, field);
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => {
      if (a[0] === NOT_STATED) return 1;
      if (b[0] === NOT_STATED) return -1;
      return b[1] - a[1];
    })
    .map(([value]) => value);
}

export function AllRolesTable({ jobs }: { jobs: Job[] }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fitFilter, setFitFilter] = useState("");
  const [trackFilter, setTrackFilter] = useState("");
  const [workModeFilter, setWorkModeFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [employmentFilter, setEmploymentFilter] = useState("");
  const [ageFilter, setAgeFilter] = useState<AgeFilter>("all");
  const [now] = useState(() => new Date());
  const [sortKey, setSortKey] = useState<SortKey>("dateAdded");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const options = useMemo(
    () => ({
      status: [...new Set(jobs.map((j) => j.status).filter(Boolean))].sort(),
      fit: [...new Set(jobs.map((j) => j.fit).filter(Boolean))].sort(),
      track: [...new Set(jobs.map((j) => j.track).filter(Boolean))].sort(),
      workMode: sortedFacet(jobs, "workMode"),
      source: sortedFacet(jobs, "source"),
      employmentType: sortedFacet(jobs, "employmentType"),
    }),
    [jobs],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let result = jobs;
    if (q)
      result = result.filter(
        (j) => j.company.toLowerCase().includes(q) || j.role.toLowerCase().includes(q),
      );
    if (statusFilter) result = result.filter((j) => j.status === statusFilter);
    if (fitFilter) result = result.filter((j) => j.fit === fitFilter);
    if (trackFilter) result = result.filter((j) => j.track === trackFilter);
    if (workModeFilter) result = result.filter((j) => facetValue(j, "workMode") === workModeFilter);
    if (sourceFilter) result = result.filter((j) => facetValue(j, "source") === sourceFilter);
    if (employmentFilter)
      result = result.filter((j) => facetValue(j, "employmentType") === employmentFilter);
    if (ageFilter !== "all") result = result.filter((j) => matchesAge(j, ageFilter, now));

    const sorted = [...result].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "dateAdded") {
        cmp = (a.dateAdded?.getTime() ?? 0) - (b.dateAdded?.getTime() ?? 0);
      } else {
        cmp = String(a[sortKey]).localeCompare(String(b[sortKey]));
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return sorted;
  }, [
    jobs,
    search,
    statusFilter,
    fitFilter,
    trackFilter,
    workModeFilter,
    sourceFilter,
    employmentFilter,
    ageFilter,
    now,
    sortKey,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageSafe = Math.min(page, totalPages);
  const pageItems = filtered.slice((pageSafe - 1) * PAGE_SIZE, pageSafe * PAGE_SIZE);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
    setPage(1);
  }

  function downloadCsv() {
    const blob = new Blob([toCsv(filtered)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "jobs.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const columns: { key: SortKey; label: string }[] = [
    { key: "company", label: "Company" },
    { key: "role", label: "Role" },
    { key: "fit", label: "Fit" },
    { key: "status", label: "Status" },
    { key: "dateAdded", label: "Date Added" },
  ];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          type="text"
          placeholder="Search company or role…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-neutral-200 px-2 py-1 text-sm dark:border-neutral-800 dark:bg-neutral-950"
        />
        {(
          [
            ["Status", statusFilter, setStatusFilter, options.status],
            ["Fit", fitFilter, setFitFilter, options.fit],
            ["Track", trackFilter, setTrackFilter, options.track],
            ["Work Mode", workModeFilter, setWorkModeFilter, options.workMode],
            ["Employment", employmentFilter, setEmploymentFilter, options.employmentType],
            ["Source", sourceFilter, setSourceFilter, options.source],
          ] as const
        ).map(([label, value, setValue, opts]) => (
          <select
            key={label}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-neutral-200 px-2 py-1 text-sm dark:border-neutral-800 dark:bg-neutral-950"
          >
            <option value="">{label}: all</option>
            {opts.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        ))}
        <select
          value={ageFilter}
          onChange={(e) => {
            setAgeFilter(e.target.value as AgeFilter);
            setPage(1);
          }}
          className="rounded-md border border-neutral-200 px-2 py-1 text-sm dark:border-neutral-800 dark:bg-neutral-950"
        >
          {AGE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={downloadCsv}
          className="ml-auto rounded-md border border-neutral-200 px-2.5 py-1 text-sm text-neutral-600 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-900"
        >
          Export CSV
        </button>
      </div>

      {filtered.length === 0 ? (
        <p className="py-6 text-center text-sm text-neutral-500">No roles match these filters.</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-left text-neutral-500 dark:border-neutral-800">
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      className="cursor-pointer px-2 py-2 font-medium"
                      onClick={() => toggleSort(c.key)}
                    >
                      {c.label} {sortKey === c.key ? (sortDir === "asc" ? "↑" : "↓") : ""}
                    </th>
                  ))}
                  <th className="px-2 py-2 font-medium">Link</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((j) => (
                  <tr
                    key={`${j.tab}:${j.rowIndex}`}
                    className="border-b border-neutral-100 dark:border-neutral-900"
                  >
                    <td className="px-2 py-2">{j.company}</td>
                    <td className="px-2 py-2">{j.role}</td>
                    <td className="px-2 py-2">{j.fit}</td>
                    <td className="px-2 py-2">{j.status}</td>
                    <td className="px-2 py-2">
                      {j.dateAdded ? formatDisplayDate(j.dateAdded) : "—"}
                    </td>
                    <td className="px-2 py-2">
                      {j.link ? (
                        <a
                          href={j.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 dark:text-blue-400"
                        >
                          Open ↗
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex items-center justify-between text-xs text-neutral-500">
            <span>
              {filtered.length} role{filtered.length === 1 ? "" : "s"}
            </span>
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pageSafe <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded border border-neutral-200 px-2 py-1 disabled:opacity-40 dark:border-neutral-800"
                >
                  Prev
                </button>
                <span>
                  Page {pageSafe} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={pageSafe >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded border border-neutral-200 px-2 py-1 disabled:opacity-40 dark:border-neutral-800"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
