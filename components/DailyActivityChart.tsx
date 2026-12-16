"use client";

import { useRouter } from "next/navigation";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";
import type { DailyPoint } from "@/lib/jobs/metrics";

const SERIES = [
  { key: "added", label: "Added", color: "#a78bfa" },
  { key: "emailed", label: "Emailed", color: "#60a5fa" },
  { key: "applied", label: "Applied", color: "#34d399" },
  { key: "replied", label: "Replied", color: "#f472b6" },
] as const;

function ChartTooltip({ active, payload, label }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload as DailyPoint;
  return (
    <div className="min-w-36 rounded-lg border border-neutral-200 bg-white p-3 text-xs shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
      <p className="mb-2 font-semibold text-neutral-900 dark:text-neutral-100">{String(label)}</p>
      <ul className="space-y-1">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
              {s.label}
            </span>
            <span className="font-medium text-neutral-900 tabular-nums dark:text-neutral-100">
              {row[s.key]}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[10px] text-neutral-400">Click to open this day</p>
    </div>
  );
}

function ChartLegend() {
  return (
    <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-neutral-600 dark:text-neutral-400">
      {SERIES.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: s.color }} />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

export function DailyActivityChart({ data }: { data: DailyPoint[] }) {
  const router = useRouter();
  const isEmpty = data.every((d) => SERIES.every((s) => d[s.key] === 0));

  return (
    <div className="w-full">
      {isEmpty && (
        <p className="mb-2 text-center text-xs text-neutral-500">
          No activity recorded in this period yet — bars and lines appear once rows have dates.
        </p>
      )}
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            onClick={(state) => {
              const label = state?.activeLabel;
              if (typeof label === "string") router.push(`/day/${label}`);
            }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              className="stroke-neutral-200 dark:stroke-neutral-800"
            />
            <XAxis
              dataKey="date"
              tickFormatter={(d: string) => d.slice(5)}
              tick={{ fontSize: 11 }}
              className="fill-neutral-500"
            />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} className="fill-neutral-500" />
            <Tooltip content={ChartTooltip} cursor={{ fill: "rgba(148,163,184,0.12)" }} />
            <Bar
              dataKey="emailed"
              name="Emailed"
              fill="#60a5fa"
              radius={[2, 2, 0, 0]}
              cursor="pointer"
            />
            <Bar
              dataKey="applied"
              name="Applied"
              fill="#34d399"
              radius={[2, 2, 0, 0]}
              cursor="pointer"
            />
            <Bar
              dataKey="replied"
              name="Replied"
              fill="#f472b6"
              radius={[2, 2, 0, 0]}
              cursor="pointer"
            />
            <Line dataKey="added" name="Added" stroke="#a78bfa" strokeWidth={2} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ChartLegend />
    </div>
  );
}
