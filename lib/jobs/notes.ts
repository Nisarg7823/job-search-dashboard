import { parseFlexibleDate } from "../dates";

const EMAILED_KEYWORD = /(emailed|mailed|sent|outreach|contacted)/i;
const DAY_MONTH = /(\d{1,2})[\s\-/]([A-Za-z]{3,})/;

/**
 * Looks for a day-month fragment near an "emailed"-type keyword in free-text
 * Notes (e.g. "emailed Nischay 16-Dec"), and resolves it against the given
 * year (Date Added's year, per §5 Phase 2). Returns `null` when there's no
 * keyword, no recognizable date, or no year to anchor the date to.
 */
export function extractEmailedDateFromNotes(notes: string, year: number | null): Date | null {
  if (!notes || !year) return null;
  if (!EMAILED_KEYWORD.test(notes)) return null;

  const match = DAY_MONTH.exec(notes);
  if (!match) return null;

  const [, day, monthText] = match;
  const monthAbbrev = monthText.slice(0, 3);
  return parseFlexibleDate(`${day}-${monthAbbrev}-${year}`);
}
