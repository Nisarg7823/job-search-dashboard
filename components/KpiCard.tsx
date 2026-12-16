export function KpiCard({
  label,
  value,
  delta,
  suffix = "",
}: {
  label: string;
  value: number;
  delta: number;
  suffix?: string;
}) {
  const arrow = delta > 0 ? "▲" : delta < 0 ? "▼" : "—";
  const deltaColor =
    delta > 0
      ? "text-emerald-600 dark:text-emerald-400"
      : delta < 0
        ? "text-rose-600 dark:text-rose-400"
        : "text-neutral-400 dark:text-neutral-500";

  return (
    <div className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
      <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">{label}</div>
      <div className="mt-1 text-2xl font-semibold">
        {value}
        {suffix}
      </div>
      <div className={`mt-1 text-xs ${deltaColor}`}>
        {arrow} {Math.abs(delta)}
        {suffix} vs previous period
      </div>
    </div>
  );
}
