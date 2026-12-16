# Job Search Dashboard

A local dashboard that tracks job-search activity from a Google Sheet and
keeps it accurate automatically by reading Gmail (read-only) for sent
emails, replies and bounces.

Status: scaffold in progress — see `Plan.md` for the full spec and
`DECISIONS.md` for defaults picked along the way. Each phase lands on its
own branch and merges to `main` once its checks pass.

## Setup

See [`SETUP.md`](./SETUP.md) for Google Cloud / OAuth setup, step by step.

```bash
npm install
cp .env.example .env.local
npm run auth
npm run dev
```

More usage docs (scripts, troubleshooting, restoring from backup) land in
Phase 6.
