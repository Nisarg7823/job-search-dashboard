# Build: Job Search Activity Dashboard (local)

You are Claude Code. Build this whole project end to end in one go, inside the current (empty) folder. Work through the phases in order. At the end of each phase, run its checks and fix anything failing before moving on. Only stop to ask me for things only I can do (creating Google Cloud credentials, clicking through the OAuth consent screen). Do not ask me design questions: every decision you need is below; where something is truly unspecified, pick the sensible default, note it in `DECISIONS.md`, and keep going.

---

## 1. What this is

I'm job hunting. Every role I find goes into a Google Sheet. I email recruiters from my Gmail and sometimes apply on company sites. I want a local web dashboard that shows, every day:

- how many roles I added, emailed, applied to, got replies from, and bounced
- exactly which roles those were, per day
- which ones need a follow-up today (emailed, no reply after N days)
- which good-fit roles nobody has contacted yet

It must stay accurate without me updating the sheet by hand: a sync job reads my Gmail (read-only) and fills in emailed / replied / bounced info.

Timezone for everything: **Asia/Kolkata (IST, UTC+05:30)**. "Today" means today in IST.

---

## 2. Data source

- Google Sheet ID: `1qFl-Ce0LZcxPb5xbOtOF8oFCJQ0DAQgwY_AOyjxRekw`
- Tab to use: **`Jobs`** only. Other tabs exist (`October`, `November`, `December`, `OpenLoop`) — never read or write them.
- Row 1 is the header. Data starts at row 2. ~400+ rows today, growing ~30–60/day.

### 2.1 Existing columns (in this order, A → Q)

| Col | Header | Meaning / format |
|---|---|---|
| A | `#` | Row number I assign (integer, may have gaps) |
| B | `Company` | Company name, may be "Not disclosed" |
| C | `Role` | Job title |
| D | `Track` | e.g. FDE, SDE, AI Engineer, GenAI, Java, Platform |
| E | `Location` | City or Remote |
| F | `Work Mode` | On-site / Hybrid / Remote |
| G | `Experience` | e.g. "2–3 yrs" |
| H | `Salary` | free text, often "Not shown" |
| I | `Fit` | `Strong` / `Good` / `Check` (sometimes blank) |
| J | `Why it fits / notes` | free text |
| K | `Source` | LinkedIn, hirist.tech, Naukri, etc. |
| L | `Link` | job URL, or text like "Open posting" |
| M | `Contact Email` | recruiter email (may be blank, may contain more than one address separated by `,` or `;` or `/`) |
| N | `Date Added` | `DD-Mon-YYYY` e.g. `16-Dec-2026` |
| O | `Status` | free text today, inconsistent (see §4) |
| P | `Applied On` | date, same format, often blank |
| Q | `Notes` | free text; other tools write things like "emailed Nischay 16-Dec", "bounced", "skip recro", "on hold" |

Header matching must be **by name, not position** (case-insensitive, trimmed), because columns may be reordered later. If a required header is missing, fail with a clear error naming it.

### 2.2 Columns this project adds (append at the end if missing)

| Header | Format | Who writes it |
|---|---|---|
| `Emailed On` | `DD-Mon-YYYY` | sync job |
| `Replied On` | `DD-Mon-YYYY` | sync job |
| `Follow-up Due` | `DD-Mon-YYYY` | sync job (computed) |
| `Last Synced` | ISO timestamp | sync job |
| `Gmail Thread` | Gmail thread URL of the latest relevant thread | sync job |

### 2.3 Write rules (hard)

- The app may only ever write to: `Status`, `Emailed On`, `Replied On`, `Follow-up Due`, `Last Synced`, `Gmail Thread`.
- Never modify, reorder, delete or insert rows. Never touch any other column. Never write to other tabs except the backup tab in §5.
- Use batched `values.batchUpdate` with exact A1 ranges per cell; never write whole rows.
- Before any write run, re-read the header row and the target cells (other tools edit this sheet concurrently). Only write a cell if its current value is still what you computed the change from; otherwise skip and log it.
- Every write run logs a diff (row #, company, column, old → new) to `logs/sync-YYYY-MM-DD.log`.

---

## 3. Stack

- **Next.js 15 (App Router) + TypeScript (strict)**, Tailwind CSS, **Recharts** for charts, **date-fns + date-fns-tz** for dates.
- **googleapis** Node client.
- **Zod** to validate parsed rows.
- **Vitest** for tests.
- Node 20+. Package manager: npm.
- Local only: `npm run dev` on http://localhost:3000. No deployment, no database. A small JSON cache file is fine (`.cache/`).

### 3.1 Auth

- OAuth 2.0 **Desktop app** client. `credentials.json` lives at `.secrets/credentials.json`, token at `.secrets/token.json`.
- Scopes, exactly:
  - `https://www.googleapis.com/auth/spreadsheets`
  - `https://www.googleapis.com/auth/gmail.readonly`
- Never request Gmail send/modify/compose scopes. The app must have no code path that sends, drafts, labels, or deletes mail.
- `npm run auth`: opens the consent URL (local loopback redirect), saves the token, prints "Auth OK as <email>".
- If the token is expired/revoked at runtime, every API route and the UI show: "Google sign-in expired — run `npm run auth`".

### 3.2 Config (`.env.local`, with `.env.example` committed)

```
SHEET_ID=1qFl-Ce0LZcxPb5xbOtOF8oFCJQ0DAQgwY_AOyjxRekw
SHEET_TAB=Jobs
TZ_NAME=Asia/Kolkata
FOLLOWUP_DAYS=5
SYNC_CRON=0 9 * * *
GMAIL_LOOKBACK_DAYS=120
MY_EMAIL=            # filled automatically by npm run auth if blank
```

`.gitignore` must include `.secrets/`, `.env*` (except `.env.example`), `.cache/`, `logs/`, `node_modules/`.

---

## 4. Status model

Canonical statuses (exact strings):

| Status | Meaning |
|---|---|
| `Not applied` | in the sheet, nothing done yet |
| `Emailed` | I emailed a contact, no reply yet |
| `Applied` | I applied on a portal/form (no email reply yet) |
| `Replied` | a human from the company/recruiter replied |
| `Bounced` | my email bounced and nothing else worked |
| `Skipped` | I decided not to pursue |
| `On hold` | parked on purpose |
| `Interview` | interview scheduled/ongoing (only set manually; sync never sets it) |
| `Rejected` | rejection received (only set manually, or by sync when the reply clearly says so — see §6.4) |
| `Closed` | posting gone / role filled |

### 4.1 Normalization map (case-insensitive, trimmed, first match wins)

Apply to `Status`, and also scan `Notes` for hints when `Status` is blank or `Not applied`:

| If text contains | → Status |
|---|---|
| `interview` | Interview |
| `reject`, `not moving forward`, `regret` | Rejected |
| `repl` (replied, reply) | Replied |
| `bounce` | Bounced |
| `applied` (and not "not applied") | Applied |
| `emailed`, `mailed`, `sent`, `outreach`, `contacted` | Emailed |
| `skip`, `not a fit`, `too senior`, `wrong stack`, `recro` | Skipped |
| `hold` | On hold |
| `closed`, `no longer`, `expired`, `gone`, `filled` | Closed |
| blank, `not applied`, `new`, `todo`, `-` | Not applied |
| anything else | leave as is, log as "unmapped" |

Status precedence when sync finds evidence (higher wins, never downgrade):
`Interview` > `Rejected` > `Replied` > `Applied` ≈ `Emailed` > `Bounced` > `Not applied`.
`Skipped`, `On hold`, `Closed` are manual decisions — sync never overrides them, except to upgrade to `Replied` if a real reply arrives (log that clearly).

`Applied` vs `Emailed`: if both happened, show `Emailed` in Status but count the row in both metrics (applied = `Applied On` not blank or status Applied).

---

## 5. Phases

### Phase 0 — Scaffold
- Create the Next.js app, Tailwind, Vitest, ESLint, Prettier.
- Folder structure:
  ```
  app/
    page.tsx                 # dashboard
    day/[date]/page.tsx      # day drill-down
    api/jobs/route.ts        # GET parsed jobs (cached)
    api/stats/route.ts       # GET computed metrics
    api/sync/route.ts        # POST run sync now
    api/health/route.ts      # GET auth + sheet reachability
  lib/
    google/auth.ts
    google/sheets.ts
    google/gmail.ts
    jobs/parse.ts            # row -> Job
    jobs/status.ts           # normalization + precedence
    jobs/metrics.ts          # all counting logic, pure functions
    sync/matcher.ts          # Gmail evidence -> row updates (pure)
    sync/run.ts              # orchestrates read -> match -> write
    dates.ts                 # IST helpers, DD-Mon-YYYY parse/format
  scripts/
    auth.ts
    migrate.ts
    sync.ts
    sync-daily.ts
  tests/
  SETUP.md README.md DECISIONS.md .env.example
  ```
- Write `SETUP.md` with exact click-by-click steps: create Google Cloud project → enable Google Sheets API + Gmail API → OAuth consent screen (External, add myself as test user) → create OAuth client ID of type Desktop app → download JSON → save as `.secrets/credentials.json` → `npm install` → `npm run auth`.

**Checks:** `npm run build` passes; `npm test` runs (empty suite ok); `npm run auth` works once I add credentials, and `GET /api/health` returns `{ sheets: "ok", gmail: "ok", email: "<me>" }`.

### Phase 1 — Read layer
- `lib/google/sheets.ts`: read `Jobs!A1:ZZ`, map headers → indexes by name.
- `lib/jobs/parse.ts`: turn each row into
  ```ts
  type Job = {
    rowIndex: number;        // actual sheet row (2-based), for writes
    num: string;             // "#" column as-is
    company: string; role: string; track: string; location: string;
    workMode: string; experience: string; salary: string;
    fit: "Strong" | "Good" | "Check" | "";
    notes: string; source: string;
    link: string | null;     // null unless it starts with http
    contactEmails: string[]; // split on , ; / whitespace, lowercased, validated
    dateAdded: Date | null;  // IST midnight
    status: CanonicalStatus | string;
    appliedOn: Date | null;
    emailedOn: Date | null; repliedOn: Date | null; followUpDue: Date | null;
    gmailThread: string | null; lastSynced: string | null;
  }
  ```
- Skip fully blank rows. Rows with a company but bad dates are kept with `null` dates and a warning.
- Date parsing must accept `16-Dec-2026`, `16-Dec-26`, `16/12/2026`, `2026-12-16`, and Google serial numbers; output always `DD-Mon-YYYY`.
- Server-side cache of the parsed sheet for 60 s; `?fresh=1` bypasses it.

**Checks:** unit tests for date parsing (all formats + garbage), email splitting, Fit normalization; `GET /api/jobs` count equals non-blank data rows in the sheet.

### Phase 2 — Migration (one-time, safe)
`npm run migrate` (dry run by default) and `npm run migrate -- --apply`.

1. Dry run prints:
   - columns that would be added
   - a table of Status mappings: `old value → new value : count`
   - list of unmapped values
   - total cells that would change
2. On `--apply`:
   - First duplicate the `Jobs` tab as `Jobs_backup_YYYYMMDD_HHmm` (Sheets `duplicateSheet`). Abort if that fails.
   - Append missing columns from §2.2 to the header row.
   - Write normalized Status values only where they differ.
   - Backfill `Emailed On` from `Notes` when it contains a recognizable date next to emailed/sent (e.g. "emailed 16-Dec"), year = year of `Date Added`.
3. Idempotent: running `--apply` again changes 0 cells (but may create another backup — only create a backup if there's something to change).

**Checks:** dry run then apply then dry run again → "0 changes"; backup tab exists; spot-check that no column outside the allowed set changed (write a test that compares a before/after snapshot of every other column).

### Phase 3 — Gmail sync
`npm run sync` (and `POST /api/sync`). Pure matching logic in `lib/sync/matcher.ts` so it's unit-testable with fixture messages.

For each job with at least one contact email (process in batches, e.g. 10 rows in parallel, with exponential backoff on 429/5xx):

**3.1 Sent evidence**
- Query: `in:sent to:<email> newer_than:<GMAIL_LOOKBACK_DAYS>d`.
- Earliest sent date → `Emailed On` if blank (never overwrite an existing earlier date; if sheet date is later than Gmail's earliest, replace with Gmail's and log).
- If status is `Not applied` → `Emailed`.
- Store the thread URL in `Gmail Thread` (`https://mail.google.com/mail/u/0/#all/<threadId>`).

**3.2 Reply evidence**
- In the same threads, plus query `from:<email> newer_than:<lookback>d`, plus `from:*@<domain>` where domain is the contact's domain **only if** the domain is not a free mail domain (gmail.com, yahoo.*, outlook.com, hotmail.com, icloud.com, proton.me, rediffmail.com).
- A reply counts only if: sent after `Emailed On`, not from me, not an auto-reply. Auto-reply detection: headers `Auto-Submitted` ≠ `no`, `X-Autoreply`, `X-Autorespond`, `Precedence: bulk|auto_reply|list`, or subject starting with "Automatic reply", "Auto:", "Out of office", "OOO".
- First qualifying reply date → `Replied On`; status → `Replied` (respect precedence §4).
- Update `Gmail Thread` to the reply's thread.

**3.3 Bounce evidence**
- Query: `from:(mailer-daemon OR postmaster) newer_than:<lookback>d "<email>"`.
- If a bounce references that exact address and there is no reply, and no other contact address on that row was delivered → status `Bounced`. If the row has several addresses and only some bounced, keep `Emailed` and log which bounced.

**3.4 Rejection hint (optional, conservative)**
- If the reply body (plain text, first 2,000 chars) contains strong phrases ("unfortunately", "not moving forward", "decided to proceed with other candidates", "position has been filled") → status `Rejected`. Otherwise `Replied`. Log the matched phrase.

**3.5 Follow-up Due**
- If status is `Emailed` and `Replied On` blank → `Follow-up Due = Emailed On + FOLLOWUP_DAYS` (calendar days, IST).
- If replied, bounced, rejected, skipped, closed, on hold → clear `Follow-up Due`.

**3.6 Bookkeeping**
- `Last Synced` = now (ISO, IST offset) on every row the sync examined.
- Write a summary at the end: rows examined, emailed set, replies found, bounces found, rejections, follow-ups due today, cells written, conflicts skipped, errors.
- Keep a local `.cache/gmail-seen.json` of processed message IDs so repeat runs are fast.
- Idempotent: a second run immediately after reports `0 cells written` (except `Last Synced`, which you may skip updating when nothing else changed — do that).

**Checks:** unit tests for matcher with fixtures: plain reply, auto-reply ignored, reply from same company domain different person, free-mail domain not used for domain matching, bounce for one of two addresses, rejection phrase, precedence never downgrades `Interview`. Integration: run sync twice → second run 0 writes.

### Phase 4 — Metrics (pure functions in `lib/jobs/metrics.ts`)
For a given IST date range:
- `added` = rows with `Date Added` in range
- `emailed` = rows with `Emailed On` in range
- `applied` = rows with `Applied On` in range (or status Applied with Date Added in range when Applied On blank)
- `replied` = rows with `Replied On` in range
- `bounced` = status Bounced and (`Emailed On` in range)
- `replyRate` = replied ÷ emailed over the **same cohort** (rows emailed in range, replied any time), shown as %
- `followUpsDueToday` = status Emailed and `Follow-up Due` ≤ today
- `untouchedGood` = Fit in {Strong, Good} and status Not applied
- Per-day series for the last 30 days: added, emailed, applied, replied.
- Breakdowns: by Fit, by Track, by Source, by Work Mode (counts and reply rate).
- Average days to reply (emailed → replied) for replied rows.

**Checks:** unit tests over a fixture of ~30 synthetic rows with hand-computed expected numbers, including edge cases at IST midnight.

### Phase 5 — Dashboard UI
Single page `/`, responsive (works on a phone screen), light + dark mode (follow system, with a toggle). Clean, minimal, no heavy borders.

Top bar: title "Job Search", last synced time ("Synced 12 min ago"), **Sync now** button (shows spinner, then a toast with the summary), date-range selector: Today / Yesterday / This week (Mon–Sun) / Last 7 days / Last 30 days / All time / custom.

Sections, in this order:

1. **KPI cards** (for the selected range): Added, Emailed, Applied, Replied, Bounced, Reply rate. Each card shows the change vs the previous equal-length period (▲/▼ and number).
2. **Follow-ups due** (always "as of today", independent of range): table sorted by most overdue first. Columns: Company, Role, Contact, Emailed On, Days since, Due (red if overdue), Links (job ↗, Gmail thread ↗). A "Copy follow-up text" button per row that copies a short template to clipboard (template in `lib/templates.ts`, includes role, company, job link, and my name "Nisarg Patel"). It must only copy — never send.
3. **Daily activity chart**: last 30 days, grouped bars (Emailed, Applied, Replied) + line (Added). Click a day → `/day/[date]`.
4. **Recent replies**: newest first, Company, Role, Replied On, days to reply, status (Replied / Rejected / Interview), Gmail thread link.
5. **Untouched good roles**: Fit Strong/Good + Not applied, sorted Strong first then newest Date Added. Show Contact Email presence as "has contact" / "no contact".
6. **Breakdowns**: small tables or bar charts for Fit, Track, Source with counts and reply rate.
7. **All roles table**: searchable (company/role), filters (Status, Fit, Track, Work Mode, Source), sortable columns, paginated 50/page, CSV export of the current filtered view.

`/day/[date]` page: for that IST date, four lists — Added, Emailed, Applied, Replied — each row with company, role, fit, contact, links. Prev/next day arrows.

UI rules:
- Every company/role row links to the job posting (`Link`) when it's a URL.
- Dates displayed as `16 Dec` (current year) or `16 Dec 2025` (other years).
- Empty states with friendly text ("No follow-ups due today").
- Loading skeletons, and a visible error banner if the API fails.

**Checks:** pick one real day, count manually in the sheet, confirm the KPI cards and `/day/[date]` match. Lighthouse accessibility ≥ 90 on `/`.

### Phase 6 — Automation and polish
- `npm run sync:daily`: long-running process using `node-cron` with `SYNC_CRON` in `TZ_NAME`. Logs each run.
- Also document in `SETUP.md` how to schedule `npm run sync` with Windows Task Scheduler, macOS `launchd`, and Linux `cron` instead, for when the app isn't running.
- `npm run start:all`: runs the Next.js server and the daily scheduler together (use `concurrently`).
- Header shows a warning chip if the last sync is older than 26 hours.
- README: what it does, setup in 5 steps, every npm script, how to change follow-up days and sync time, how to restore from the backup tab, troubleshooting (expired token, quota errors, header not found).

**Checks:** from a fresh clone, following only README + SETUP.md, the app runs and syncs.

---

## 6. Non-negotiables

1. Gmail is read-only. No code that sends, drafts, labels or deletes mail.
2. Backup before the first structural sheet change; only allowed columns are ever written.
3. Secrets never committed. `git init` the project with a first commit at the end of each phase (message: `phase N: <summary>`).
4. All business logic (status, matching, metrics, dates) is pure and unit-tested; API routes are thin.
5. Everything in IST.

## 7. When you're done

Print a short summary: what was built, test results, and the exact commands for me to run, in order:
```
npm install
npm run auth
npm run migrate          # dry run, review
npm run migrate -- --apply
npm run sync
npm run start:all
```
