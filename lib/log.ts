import fs from "node:fs";
import path from "node:path";
import { istDateKey } from "./dates";

export type DiffEntry = {
  rowIndex: number;
  company?: string;
  column: string;
  oldValue: string;
  newValue: string;
};

/** Appends a write run's diffs to `logs/<prefix>-YYYY-MM-DD.log` (§2.3). Returns the file path, or null if there was nothing to log. */
export function appendDiffLog(prefix: string, entries: DiffEntry[]): string | null {
  if (entries.length === 0) return null;
  const dir = path.join(process.cwd(), "logs");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${prefix}-${istDateKey(new Date())}.log`);
  const lines = entries.map(
    (e) =>
      `${new Date().toISOString()} row=${e.rowIndex} company="${e.company ?? ""}" ${e.column}: "${e.oldValue}" -> "${e.newValue}"`,
  );
  fs.appendFileSync(file, lines.join("\n") + "\n");
  return file;
}
