"use client";

import { useState } from "react";

type SyncSummary = {
  examined: number;
  emailedSet: number;
  repliesFound: number;
  bouncesFound: number;
  rejections: number;
  followUpsDueToday: number;
  cellsWritten: number;
  conflictsSkipped: number;
  errors: string[];
};

export function SyncButton({ onDone }: { onDone: () => void }) {
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  async function handleClick() {
    setSyncing(true);
    setToast(null);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const body = await res.json();
      if (!res.ok) {
        setToast(`Sync failed: ${body.error ?? "unknown error"}`);
      } else {
        const s = body as SyncSummary;
        setToast(
          `Synced: ${s.examined} examined, ${s.cellsWritten} cell(s) written` +
            (s.errors.length ? `, ${s.errors.length} error(s)` : ""),
        );
        onDone();
      }
    } catch (err) {
      setToast(`Sync failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSyncing(false);
      setTimeout(() => setToast(null), 6000);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleClick}
        disabled={syncing}
        className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60 dark:bg-white dark:text-neutral-900"
      >
        {syncing ? "Syncing…" : "Sync now"}
      </button>
      {toast && (
        <div className="absolute right-0 top-full z-10 mt-2 w-72 rounded-md border border-neutral-200 bg-white p-3 text-xs shadow-lg dark:border-neutral-800 dark:bg-neutral-900">
          {toast}
        </div>
      )}
    </div>
  );
}
