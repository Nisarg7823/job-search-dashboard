export type AutoReplyInput = {
  headers: Record<string, string>;
  subject: string;
};

const AUTO_SUBJECT_PREFIXES = [/^automatic reply/i, /^auto:/i, /^out of office/i, /^ooo/i];

function header(headers: Record<string, string>, name: string): string | undefined {
  return headers[name.toLowerCase()];
}

/** Detects auto-replies by header or subject, per §3.2. */
export function isAutoReply({ headers, subject }: AutoReplyInput): boolean {
  const autoSubmitted = header(headers, "Auto-Submitted");
  if (autoSubmitted && autoSubmitted.trim().toLowerCase() !== "no") return true;

  if (header(headers, "X-Autoreply") !== undefined) return true;
  if (header(headers, "X-Autorespond") !== undefined) return true;

  const precedence = header(headers, "Precedence")?.trim().toLowerCase();
  if (precedence === "bulk" || precedence === "auto_reply" || precedence === "list") return true;

  return AUTO_SUBJECT_PREFIXES.some((re) => re.test(subject.trim()));
}
