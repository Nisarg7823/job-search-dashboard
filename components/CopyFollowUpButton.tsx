"use client";

import { useState } from "react";
import { followUpTemplate } from "@/lib/templates";

export function CopyFollowUpButton({ role, company, link }: { role: string; company: string; link: string | null }) {
  const [copied, setCopied] = useState(false);

  async function handleClick() {
    try {
      await navigator.clipboard.writeText(followUpTemplate({ role, company, link }));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable (e.g. insecure context) — nothing to recover to.
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="rounded-md border border-neutral-200 px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-900"
    >
      {copied ? "Copied!" : "Copy follow-up text"}
    </button>
  );
}
