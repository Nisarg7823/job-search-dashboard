# Decisions

Defaults picked where the spec left something unspecified, and notable
tradeoffs. Newest first.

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
