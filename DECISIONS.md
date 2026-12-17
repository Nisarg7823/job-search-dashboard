# Decisions

Defaults picked where the spec left something unspecified, and notable
tradeoffs. Newest first.

## Post-launch: Sent view and multi-tab

- **Sent-folder view is Gmail-first** (`lib/sync/sent.ts`, `GET /api/sent`): it lists
  everything in Sent for 2/7/30/120 days, independent of the sheet, because the sync can
  only see mail to addresses already in a row. Status per thread: Replied (a later
  non-auto-reply message from someone else) beats Bounced (mailer-daemon/postmaster)
  beats Awaiting reply. Recipients are matched to rows by contact email. Results are cached
  5 minutes in memory.
- **Multiple tabs via `SHEET_TABS`** (default `Jobs,October,November,December`; the first
  is primary). Each tab is parsed with its own header positions, so writes use that tab's
  column indexes. Jobs, October, November and December number their rows sequentially
  (1–137, 138+, 161+, 196–435), so nothing is double-counted. OpenLoop is not included
  because its structure is different.
- **Run-heading rows are not jobs**: a row without a Company (for example
  `── Run date: 03-Dec-2026 ──`) is skipped by the parser and by the migration planner,
  otherwise the planner would write "Not applied" into those rows.
- **Migration is per tab with a backup per tab**, and widens a tab's grid first when it has
  fewer columns than the five added ones need (December has 18 and needs 23).
- **A non-primary tab that is not migrated yet is reported in the sync summary and skipped**
  rather than aborting the run; the primary tab still fails loudly as before.
- Row keys in the UI are `tab:row`, because row numbers now repeat across tabs.

## Dashboard tabs, fresh-only untouched list, automatic sync

- **Tabs instead of one long page**: Overview (KPIs, follow-ups, chart, Sent mail),
  Recent replies, Untouched good roles, Breakdowns, All roles. The selected tab is kept in
  the URL hash. Recent replies now lists the last 50, not 10.
- **Untouched good roles** means Fit Strong or Good, status "Not applied", never emailed,
  and added within the last 10 days (`isUntouchedGood`, `UNTOUCHED_MAX_AGE_DAYS`). Roles with
  no Date Added are excluded because their age is unknown. The KPI count uses the same rule.
- **Sync runs inside the server** (`instrumentation.ts` -> `lib/sync/scheduler.ts`) instead
  of needing `npm run sync`. Default `SYNC_CRON` is every 15 minutes, with a first run 15
  seconds after startup. `runSyncGuarded` makes the scheduler and the Sync now button share
  one run, and clears the jobs and sent caches afterwards. The page re-fetches every 2 minutes.
  Trade-off: it only syncs while the app is running; `npm run sync:daily` remains for
  syncing without the app.

## Grouped filters (Work Mode, Source, Employment)

- The sheet's Work Mode and Source cells are free text (37 and 63 spellings), so
  `lib/jobs/normalize.ts` groups them for the All roles filters and the Breakdowns. The
  sheet is never rewritten.
- **Work mode**: Remote, Hybrid, On-site, Not stated. Anything mentioning hybrid, or both
  remote and on-site ("Remote or on-site"), is Hybrid. "Work from home" is Remote; walk-in
  drives are On-site. "Full-time"/"Permanent" in that column are not a work mode.
- **Source**: "Company listings" covers company careers pages, ATS boards (Lever, Greenhouse,
  Ashby, Workable, Workday) and government sites. Every LinkedIn variant, jobs or posts, is
  "LinkedIn". Other job boards keep their own name (Cutshort, Indeed, Hirist, Naukri, ...).
- **Employment type** is a new filter and breakdown. The sheet has no such column, so it is
  read from the Work Mode cell and the role title (Full-time/Permanent, Internship,
  Contract, Part-time); everything else is "Not stated" rather than assumed. Adding an
  "Employment Type" column to the sheet would make it complete.

## Phase 6

- **`npm run sync:daily` (`scripts/sync-daily.ts`) uses `node-cron`**,
  scheduling `runSync` on `SYNC_CRON` interpreted in `TZ_NAME`, plus one
  immediate run on startup so a freshly started (or restarted) process
  gives feedback right away rather than waiting for the next cron tick.
  It's a long-running process, wired into `npm run start:all` alongside
  `next start` via `concurrently` (already scripted in `package.json`
  since Phase 0). `SETUP.md` documents the OS-scheduler alternative
  (launchd/cron/Task Scheduler running `npm run sync` directly) for
  anyone who'd rather not keep a long-running Node process around.
- **Stale-sync chip** computed from the actual data, not the API
  response's fetch time: `DashboardClient` takes `max(job.lastSynced)`
  across every row and flags it stale past 26h (or if no row has ever
  been synced). This is the real signal the spec's "last sync older than
  26 hours" warning is about — the sheet's own `Last Synced` column —
  rather than how recently the dashboard itself last called `/api/jobs`
  (which the in-memory 60s cache in `lib/jobs/cache.ts` already surfaces
  separately as "last synced ... ago" wording next to it).
- **README.md** documents every npm script, every `.env.local` variable
  and what changing it does, how to restore from a `migrate -- --apply`
  backup tab, and troubleshooting beyond the Google-auth issues already
  in `SETUP.md`.

## Phase 5

- **Whole page is a client component** (`components/DashboardClient.tsx`,
  mounted from a trivial `app/page.tsx` server component), fetching
  `/api/jobs` and `/api/stats` on load and on range change, rather than a
  server-rendered page. Simpler for a single-user local tool with this
  much client-side interactivity (range selector, search/filter/sort/
  paginate, sync button, theme toggle) than threading server/client
  boundaries through every section.
- **Dark mode**: Tailwind v4's class-based `dark:` variant
  (`@custom-variant dark (&:where(.dark, .dark *));`) plus a tiny inline
  script in `app/layout.tsx` that resolves `localStorage.theme` or
  `prefers-color-scheme` into an explicit `.light`/`.dark` class on
  `<html>` *before* paint — the resolved class never matches what the
  server rendered, so `<html>` carries `suppressHydrationWarning`
  (the same pattern the `next-themes` package uses, reimplemented here
  as five lines rather than adding the dependency).
- **`lib/dates.ts` hardcodes `IST_TZ = "Asia/Kolkata"`** instead of
  reading it from `lib/env.ts`: that module reads `.env.local` via
  `node:fs`, which breaks when bundled into a client component. Since §6
  Non-negotiables already pins everything to IST unconditionally, this
  cost nothing — see Phase 1's "two notes columns" entry for the earlier
  `lib/dates.ts` design; this only changes where the constant comes from.
- **`lib/client/job.ts`** converts the `Job` DTO's date fields (ISO
  strings over JSON) back into `Date`s on the client — the only
  client-side "parsing" needed, since every ISO string already encodes
  the correct UTC instant and `lib/dates.ts`'s IST-aware formatting works
  the same on parsed dates regardless of where they were parsed.
- **No unit tests for the UI components** — consistent with §Non-negotiable
  4 ("business logic is pure and unit-tested; API routes are thin") and
  Phase 5's own Checks, which call for a manual spot-check against the
  real sheet and a Lighthouse pass, not component tests. Verified instead
  by running the dev server and exercising search/filter/sort/CSV export/
  theme toggle in a real browser against fixture data (no Google
  credentials exist in this environment to test the real data path).
- **"Synced by last-write time" vs. "stale after 26h" warning chip**:
  deferred to Phase 6, which is where the spec places it.

## Phase 4

- **Date ranges are `[start, end)`** — `end` exclusive — everywhere in
  `lib/jobs/metrics.ts` and `lib/jobs/range.ts`. Keeps every comparison a
  plain `>= / <` with no off-by-one risk at day boundaries, which matters
  since every boundary here is an IST midnight, not a UTC one.
  `GET /api/stats`'s `custom` range takes inclusive `from`/`to` calendar
  dates from the query string and converts once, at the edge.
- **`replyRate` and breakdown reply rates round to the nearest integer
  percent** — the spec says "shown as %" without specifying precision;
  whole percents read cleanest in a KPI card or a small breakdown table.
- **`untouchedGood` and `followUpsDueToday` ignore the selected range
  entirely** (§Phase 4 doesn't scope either to a range — they're both
  "right now" questions: good-fit roles nobody's touched, and what's
  overdue today), unlike `added`/`emailed`/`applied`/`replied`/`bounced`,
  which are scoped to whatever range the dashboard has selected.
- **`GET /api/stats` always returns the previous equal-length period's
  metrics alongside the current one** (`previousEqualRange`), so Phase 5's
  KPI cards can show the ▲/▼ without a second request.

## Phase 3

- **"Same threads" reply evidence**: §3.2 says to also check replies "in
  the same threads" as the sent evidence. Implemented by fetching the full
  thread (`gmail.users.threads.get`) for every thread a sent message
  belongs to, and treating every message in it not sent by me as a
  candidate reply — this also naturally covers a reply from a different
  person at the same company replying on the original thread, without
  needing a separate domain query to catch it. The `from:<email>` and
  `from:*@<domain>` text queries then catch replies in *other* threads
  (e.g. the recruiter replied by starting a new email rather than hitting
  Reply).
- **Sync assumes Phase 2 migration already ran**: `runSync` throws a clear
  error naming the missing column if any §2.2 column isn't on the sheet
  yet, telling the user to run `npm run migrate -- --apply` first, rather
  than trying to normalize Status itself. This matches the spec's own
  run order (migrate once, then sync) and keeps "classify this raw text"
  logic in one place (`lib/jobs/status.ts`, used by both, but only
  migrate ever writes a non-canonical Status cell back to canonical).
- **`Last Synced` is written only when something else on the row
  changed** (§3.6's own clarification) — `runSync` tracks a `rowChanged`
  flag per job and skips the `Last Synced` write otherwise, which is what
  makes "second run → 0 cells written" literally true rather than "0
  cells written except timestamps."
- **Bounce detection is existence-only**: a contact address counts as
  bounced if `from:(mailer-daemon OR postmaster) ... "<email>"` returns
  *any* message — no attempt to parse bounce-message MIME structure for
  the exact failed recipient. Good enough fidelity for personal-scale use
  and keeps the Gmail-facing code simple; `lib/sync/matcher.ts` itself
  only ever sees a boolean per contact, which is what's unit-tested.
- **Rejection detection only runs on the first qualifying reply**, not
  every message in a thread — matches §3.4's framing ("the reply body")
  and keeps "first reply decides Replied vs Rejected" unambiguous.
- **`.cache/gmail-seen.json` caches parsed message detail, not query
  results** — Gmail search (`messages.list`/`threads.get`) always runs
  fresh (new messages can appear), but a message ID already in the cache
  skips a second `messages.get` call. Speeds up repeat runs without
  risking stale search results.
- **Diff log**: sync writes to `logs/sync-YYYY-MM-DD.log` via the same
  `appendDiffLog` migrate uses (see Phase 2's note on the log filename).

## Phase 2

- **Diff log filename**: §2.3 says writes log to `logs/sync-YYYY-MM-DD.log`,
  but that rule sits above both the migration and the live sync, which are
  separate write runs. `lib/log.ts`'s `appendDiffLog(prefix, entries)` takes
  a prefix so each gets its own file — `logs/migrate-YYYY-MM-DD.log` here,
  `logs/sync-YYYY-MM-DD.log` (matching the spec's literal name) in Phase 3.
- **"Only create a backup if there's something to change"**: computed from
  the same dry-run plan `--apply` prints — if `totalCellChanges` is 0 *and*
  no columns are missing, `--apply` prints "0 changes" and returns before
  calling `backupJobsTab`, satisfying the idempotency check (apply twice →
  second run backs up nothing and writes nothing).
- **Header append is all-or-nothing per run, not per column**: when any of
  the five §2.2 columns are missing, all of them get appended together in
  one `values.update` call at the end of the current header row — simpler
  than tracking column order independently, and harmless since matching is
  by name, not position.
- **Concurrent-edit guard (§2.3)**: `lib/google/writer.ts`'s
  `verifyAndWriteCells` re-reads every target cell in one `batchGet`
  immediately before writing, and only writes cells whose value still
  equals what the change was computed from; mismatches are skipped and
  returned to the caller to log, never silently retried or overwritten.
  Both the migration (Phase 2) and the sync (Phase 3) write through this
  one function, so the guard only needed writing and testing once.

## Phase 1

- **Two distinct "notes" columns**: the sheet has both column J ("Why it
  fits / notes") and column Q ("Notes"), but the spec's `Job` type sketch
  only lists one `notes` field. They mean different things — J is fit
  rationale, Q is where sync evidence and action notes like "emailed
  Nischay 16-Dec" or "bounced" live, and §4.1's status-hint scanning and
  Phase 2/3's note-based backfilling both mean column Q specifically.
  Conflating them would make status inference read fit commentary by
  accident, so `Job` has both `whyItFits` (col J) and `notes` (col Q).
- **Sheets read uses `valueRenderOption: UNFORMATTED_VALUE`**: returns
  dates as raw serial numbers instead of locale-formatted strings,
  sidestepping locale ambiguity (is "03-04-2026" March 4 or April 3?) for
  every date column. `parseFlexibleDate` accepts both forms either way,
  so manually-typed sheet cells and API-read cells both work.
- **2-digit years** (`16-Dec-26`) resolve as `2000 + yy`. Fine through
  2099, and this sheet only ever holds recent job-search dates.
- **Required-header check**: `getJobs` (`lib/jobs/cache.ts`) checks every
  §2.1 header exists before parsing any row, via `requireHeaderIndex`,
  and throws a `MissingHeaderError` naming the missing column — satisfies
  "fail with a clear error naming it" from §2.1.
- **60s sheet cache**: a module-level variable in `lib/jobs/cache.ts`
  (not a file-based cache under `.cache/`, despite `.env.example`'s
  comment about a cache file) — it's simpler, and a dev server / single
  Node process is the only thing this project runs locally. `?fresh=1`
  (wired into `GET /api/jobs`) bypasses it. `.cache/` on disk is reserved
  for Phase 3's `gmail-seen.json` dedupe file instead.

## Phase 0

- **Repo name / visibility**: `job-search-dashboard`, public on GitHub, per
  explicit choice at project kickoff.
- **One branch per phase**: each phase is built on `phase-N-<name>`,
  reviewed against its own checks, then merged to `main` and deleted.
- **TypeScript path alias**: kept create-next-app's default `@/*` → project
  root (not `src/*`, since the spec's folder layout has no `src/` dir).
- **Env loading for scripts**: Next.js auto-loads `.env.local` for the app
  and API routes, but standalone scripts run via `tsx` do not get that.
  `lib/env.ts` loads `.env.local` (falling back to `.env`) explicitly with
  `dotenv`, then exposes a typed `env` object; it's safe to import this
  from both the app and the scripts without double-loading problems,
  since `dotenv` never overrides a variable that's already set.
- **OAuth client library**: used `google-auth-library`'s `OAuth2Client`
  directly (it's what `googleapis` uses internally) rather than wrapping
  it further, since the Desktop-app loopback flow doesn't need anything
  else.
- **`npm run auth` browser opening**: best-effort `open`/`xdg-open`/`start`
  based on `process.platform`; the auth URL is always printed to the
  terminal too, so a failed auto-open never blocks sign-in.
- **Dev-dependency versions**: pinned `vitest@3` → `@latest` (5.x) and
  `@types/node@22` to clear a `tinypool` prototype-pollution/RCE advisory
  in vitest's worker pool. `next@15.5.31` (pinned, per spec: "Next.js 15")
  still bundles a vulnerable `postcss` range (XSS / path traversal in
  source-map handling); fixing that would mean moving to Next 16, which
  the spec explicitly rules out. Accepted as a dev-time-only build-tool
  risk for a project that is never deployed.
- **`.secrets/`, `.cache/`, `logs/` directories**: not created with
  placeholder files; each is fully git-ignored and the code that writes
  into them creates the directory on first use (`fs.mkdirSync` with
  `recursive: true`).
