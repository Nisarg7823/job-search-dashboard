// IST date helpers. Parsing/formatting logic lands in Phase 1 with full test
// coverage; this placeholder exists so other Phase 0 modules have a stable
// import path.
import { env } from "./env";

export const IST_TZ = env.tzName || "Asia/Kolkata";

export function nowIso(): string {
  return new Date().toISOString();
}
