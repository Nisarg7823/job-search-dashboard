// Filled in Phase 5 (day drill-down: Added / Emailed / Applied / Replied).
export default async function DayPage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-2 p-8 text-center">
      <h1 className="text-xl font-semibold">Day view: {date}</h1>
      <p className="text-sm text-neutral-500">Day drill-down lands in Phase 5.</p>
    </main>
  );
}
