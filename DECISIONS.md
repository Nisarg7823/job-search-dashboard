# Decisions

Defaults picked where the spec left something unspecified, and notable
tradeoffs. Newest first.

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
