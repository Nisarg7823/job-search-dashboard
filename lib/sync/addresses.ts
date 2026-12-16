const EMAIL_RE = /[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;

/** Extracts lowercased, de-duplicated email addresses from a To/Cc header value. */
export function parseAddressList(headerValue: string): string[] {
  const seen = new Set<string>();
  for (const match of headerValue.matchAll(EMAIL_RE)) seen.add(match[0].toLowerCase());
  return [...seen];
}
