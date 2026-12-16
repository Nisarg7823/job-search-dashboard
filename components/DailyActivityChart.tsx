"use client";

import { useRouter } from "next/navigation";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailyPoint } from "@/lib/jobs/metrics";

export function DailyActivityChart({ data }: { data: DailyPoint[] }) {
  const router = useRouter();

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          onClick={(state) => {
            const label = state?.activeLabel;
            if (typeof label === "string") router.push(`/day/${label}`);
          }}
        >
          <CartesianGrid strokeDasharray="3 3" className="stroke-neutral-200 dark:stroke-neutral-800" />
          <XAxis
            dataKey="date"
            tickFormatter={(d: string) => d.slice(5)}
            tick={{ fontSize: 11 }}
            className="fill-neutral-500"
          />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} className="fill-neutral-500" />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="emailed" name="Emailed" fill="#60a5fa" radius={[2, 2, 0, 0]} cursor="pointer" />
          <Bar dataKey="applied" name="Applied" fill="#34d399" radius={[2, 2, 0, 0]} cursor="pointer" />
          <Bar dataKey="replied" name="Replied" fill="#f472b6" radius={[2, 2, 0, 0]} cursor="pointer" />
          <Line dataKey="added" name="Added" stroke="#a78bfa" strokeWidth={2} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
