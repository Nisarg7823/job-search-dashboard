const REJECTION_PHRASES = [
  "unfortunately",
  "not moving forward",
  "decided to proceed with other candidates",
  "position has been filled",
];

/** Scans the first 2000 chars of a reply body for a strong rejection phrase (§3.4). Returns the matched phrase, or null. */
export function detectRejection(bodySnippet: string): string | null {
  const window = bodySnippet.slice(0, 2000).toLowerCase();
  for (const phrase of REJECTION_PHRASES) {
    if (window.includes(phrase)) return phrase;
  }
  return null;
}
