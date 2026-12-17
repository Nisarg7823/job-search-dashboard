export type CanonicalStatus =
  | "Not applied"
  | "Emailed"
  | "Applied"
  | "Replied"
  | "Bounced"
  | "Skipped"
  | "On hold"
  | "Interview"
  | "Rejected"
  | "Closed";

/** Statuses sync must never downgrade away from, in rising priority order (§4.1). */
export const STATUS_PRECEDENCE: CanonicalStatus[] = [
  "Not applied",
  "Bounced",
  "Emailed",
  "Applied",
  "Replied",
  "Rejected",
  "Interview",
];

export function precedenceRank(status: CanonicalStatus): number {
  const i = STATUS_PRECEDENCE.indexOf(status);
  return i === -1 ? -1 : i;
}

/** True if moving from `from` to `to` is an upgrade (or no-op), never a downgrade. */
export function isStatusUpgrade(from: CanonicalStatus, to: CanonicalStatus): boolean {
  return precedenceRank(to) >= precedenceRank(from);
}

/**
 * Classifies free text against the §4.1 normalization map, first match wins.
 * Returns `"unmapped"` for text that matches none of the rules (left as-is
 * by callers, logged as unmapped).
 */
export function classifyText(raw: string): CanonicalStatus | "unmapped" {
  const value = raw.trim().toLowerCase();
  if (!value) return "Not applied";
  if (value.includes("interview")) return "Interview";
  if (
    value.includes("reject") ||
    value.includes("not moving forward") ||
    value.includes("regret")
  ) {
    return "Rejected";
  }
  if (value.includes("repl")) return "Replied";
  if (value.includes("bounce")) return "Bounced";
  if (value.includes("applied") && !value.includes("not applied")) return "Applied";
  if (
    value.includes("emailed") ||
    value.includes("mailed") ||
    value.includes("sent") ||
    value.includes("outreach") ||
    value.includes("contacted")
  ) {
    return "Emailed";
  }
  if (
    value.includes("skip") ||
    value.includes("not a fit") ||
    value.includes("too senior") ||
    value.includes("wrong stack") ||
    value.includes("recro")
  ) {
    return "Skipped";
  }
  if (value.includes("hold")) return "On hold";
  if (
    value.includes("closed") ||
    value.includes("no longer") ||
    value.includes("expired") ||
    value.includes("gone") ||
    value.includes("filled")
  ) {
    return "Closed";
  }
  if (value === "not applied" || value === "new" || value === "todo" || value === "-") {
    return "Not applied";
  }
  return "unmapped";
}

/**
 * Classifies a row's Status, falling back to scanning Notes for hints only
 * when Status itself is blank or Not applied (§4.1). Never falls back for
 * genuinely unmapped Status text.
 */
export function classifyStatus(statusRaw: string, notesRaw = ""): CanonicalStatus | "unmapped" {
  const fromStatus = classifyText(statusRaw);
  if (fromStatus !== "Not applied") return fromStatus;
  if (notesRaw) {
    const fromNotes = classifyText(notesRaw);
    if (fromNotes !== "unmapped") return fromNotes;
  }
  return fromStatus;
}
