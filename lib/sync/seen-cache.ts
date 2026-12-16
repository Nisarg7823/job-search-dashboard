import fs from "node:fs";
import path from "node:path";
import type { GmailMessage } from "./matcher";

type CachedMessage = Omit<GmailMessage, "date"> & { dateMs: number };

const CACHE_PATH = path.join(process.cwd(), ".cache", "gmail-seen.json");

/** Loads previously-fetched Gmail message details, keyed by message ID. Corrupt/missing cache is treated as empty. */
export function loadSeenCache(): Map<string, GmailMessage> {
  const map = new Map<string, GmailMessage>();
  if (!fs.existsSync(CACHE_PATH)) return map;
  try {
    const raw = JSON.parse(fs.readFileSync(CACHE_PATH, "utf8")) as Record<string, CachedMessage>;
    for (const [id, m] of Object.entries(raw)) {
      map.set(id, { ...m, date: new Date(m.dateMs) });
    }
  } catch {
    // Corrupt cache file — start fresh rather than fail the sync.
  }
  return map;
}

export function saveSeenCache(cache: Map<string, GmailMessage>): void {
  const dir = path.dirname(CACHE_PATH);
  fs.mkdirSync(dir, { recursive: true });
  const serializable: Record<string, CachedMessage> = {};
  for (const [id, m] of cache.entries()) {
    serializable[id] = { ...m, dateMs: m.date.getTime() };
  }
  fs.writeFileSync(CACHE_PATH, JSON.stringify(serializable));
}
