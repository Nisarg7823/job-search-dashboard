# Job Search Dashboard

A local dashboard that tracks job-search activity from a Google Sheet and
keeps it accurate automatically by reading Gmail (read-only) for sent
emails, replies and bounces.

It never sends mail and only writes to a small, fixed set of columns on
the sheet's `Jobs` tab (status, the three date columns, follow-up due,
Gmail thread link, last synced) — see `Plan.md` §2.3 for the exact
write-safety rules this follows.

## What it does

- Reads your `Jobs` sheet and normalizes its `Status` column into one of
  a fixed set of canonical statuses (`Not applied`, `Emailed`, `Applied`,
  `Replied`, `Bounced`, `Skipped`, `On hold`, `Closed`, `Interview`,
  `Offer`), inferring from free-text `Notes` where `Status` is blank.
- Reads every tab listed in `SHEET_TABS` (monthly tabs included); run-heading rows such as `── Run date … ──` are ignored. Each tab keeps its own columns; migration adds the five sync columns to each one, with a per-tab backup first.
- A **Sent mail** table built straight from Gmail's Sent folder (2 / 7 / 30 / 120 days) shows every mail you sent, whether or not it is in the sheet, with Replied / Bounced / Awaiting reply status and the matching company when the recipient is in a tab.
- Syncs against Gmail (read-only): for each row's contact email(s), finds
  the earliest sent message (→ `Emailed On`), any qualifying reply (→
  `Replied On`, Gmail thread link), and whether every contact bounced (→
  `Bounced`). Never downgrades a manually-set status like `Interview` or
  `Offer`; a manual `Skipped`/`On hold`/`Closed` can still be upgraded to
  `Replied` if a real reply comes in.
- Computes follow-ups due (emailed, no reply, `FOLLOWUP_DAYS` elapsed),
  daily activity, reply rate, and breakdowns by fit / track / source /
  work mode — for a selectable date range, each against the equal-length
  prior period.
- A single-page dashboard: KPI cards, a follow-ups-due table with a
  one-click "copy follow-up text" button, a daily activity chart you can
  click into for a day's detail, recent replies, untouched good-fit roles,
  and a searchable/filterable/sortable/paginated/CSV-exportable table of
  every role. Light/dark mode. A `/day/<date>` page for one day's detail.
- A daily sync scheduler (`npm run sync:daily`, or your own OS scheduler
  — see `SETUP.md`) and a header chip that warns if the last sync is more
  than 26 hours old.

Everything is local: your OAuth token lives in `.secrets/`, nothing is
sent anywhere except Google's own APIs.

## Setup

See [`SETUP.md`](./SETUP.md) for Google Cloud / OAuth setup, step by
step — the one-time part only you can do (creating credentials, approving
the consent screen).

```bash
npm install
cp .env.example .env.local      # fill in details below, if different from the defaults
npm run auth                    # opens a browser tab for Google sign-in
npm run migrate                 # dry run: prints what it would change
npm run migrate -- --apply      # backs up the tab, then applies the migration
npm run sync                    # one-off sync against Gmail
npm run start:all                # builds + starts the app and the daily sync scheduler
```

Then open `http://localhost:3000`.

## npm scripts

| Script               | What it does                                                                 |
| -------------------- | ----------------------------------------------------------------------------- |
| `npm run dev`         | Starts the app in development mode (no daily scheduler).                      |
| `npm run build`       | Production build.                                                             |
| `npm run start`       | Starts the production build (`npm run build` first).                         |
| `npm run start:all`   | Builds, starts the production server **and** the daily sync scheduler together. |
| `npm run lint`        | ESLint.                                                                        |
| `npm test`            | Runs the unit/integration test suite (Vitest).                                |
| `npm run auth`        | One-time (or re-run after revoking access) interactive Google sign-in.        |
| `npm run migrate`     | Dry run of the one-time sheet migration — prints a report, changes nothing.    |
| `npm run migrate -- --apply` | Backs up the `Jobs` tab, then applies the migration (adds columns, normalizes statuses). |
| `npm run sync`        | Runs one Gmail sync pass immediately and prints a summary.                     |
| `npm run sync:daily`  | Long-running: schedules `npm run sync`'s logic on `SYNC_CRON`, runs once on startup, logs every run. |

## Configuration (`.env.local`)

| Variable              | Default                      | What it controls                                                        |
| ---------------------- | ----------------------------- | ------------------------------------------------------------------------ |
| `SHEET_ID`             | (the project's sheet)        | The Google Sheet to read/write.                                         |
| `SHEET_TAB`            | `Jobs`                        | The primary tab (used when `SHEET_TABS` is not set).                    |
| `SHEET_TABS`           | `Jobs,October,November,December` | Comma-separated tabs that are read and synced. The first is the primary tab. Add a new month here when you start it, then run `npm run migrate -- --apply` once. |
| `TZ_NAME`              | `Asia/Kolkata`                 | Timezone everything is computed and displayed in. Also used by `sync:daily` to interpret `SYNC_CRON`. |
| `FOLLOWUP_DAYS`        | `7`                            | How many days after `Emailed On` with no reply before a row shows up under "Follow-ups due". To change it, edit this value and restart the app / re-run sync. |
| `SYNC_CRON`            | `0 9 * * *`                    | Cron expression for the daily sync (5-field, minute hour day month weekday), interpreted in `TZ_NAME`. To change the sync time, edit this and restart `sync:daily` (or `start:all`). |
| `GMAIL_LOOKBACK_DAYS`  | `120`                          | How far back in Gmail to search for evidence per contact.               |
| `MY_EMAIL`             | (blank; backfilled by `npm run auth`) | Your own address, used to filter out "replies" that are actually messages you sent. |

## Restoring from a backup

`npm run migrate -- --apply` always makes a full copy of the `Jobs` tab
before changing anything, named `Jobs_backup_YYYYMMDD_HHmm` (IST). To
restore:

1. Open the spreadsheet in Google Sheets.
2. Right-click the `Jobs_backup_...` tab you want → **Copy to** → **This
   spreadsheet** (or just rename tabs: rename `Jobs` to something else,
   then rename the backup tab to `Jobs`).
3. Delete the tab you no longer want, if any.

The daily sync never backs up on its own (it only ever changes a fixed
small set of cells and only after re-reading them to check nothing
changed concurrently — see `Plan.md` §2.3) — only `migrate -- --apply`
does, since it's the one operation that touches structure (adding
columns) rather than just cell values.

## Troubleshooting

See [`SETUP.md`](./SETUP.md#troubleshooting) for Google Cloud / OAuth
issues. A few more:

- **Dashboard shows "Missing .secrets/credentials.json" or "Google
  sign-in expired"** — run through `SETUP.md`, or re-run `npm run auth`.
- **"Sync is stale" chip won't go away** — it reflects the most recent
  `Last Synced` value across all rows in the sheet; run `npm run sync`
  (or check that `sync:daily` / your OS scheduler is actually running).
- **A row's status looks wrong after sync** — sync never downgrades a
  manually-set status (`Interview`, `Offer`, `Skipped`, `On hold`,
  `Closed`) except to upgrade `Skipped`/`On hold`/`Closed` to `Replied`
  on a genuine reply; if something looks off, check `logs/sync-*.log` for
  the exact cell diff that was written, with before/after values.
- **A cell write was skipped ("conflicts skipped" in the sync summary)**
  — the sync tool re-reads a cell immediately before writing it and skips
  (without overwriting) if it changed since the row was read, to avoid
  clobbering an edit you made in the sheet while sync was running. Just
  run sync again.
- **Something else seems off** — check `DECISIONS.md` for the default
  that was picked and why; it may be deliberate.
