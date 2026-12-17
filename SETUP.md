# Setup

One-time steps to get this running on your machine. You only need to do
this once, even though the token/credentials can be refreshed later.

## 1. Create a Google Cloud project

1. Go to the [Google Cloud console](https://console.cloud.google.com/).
2. Click the project dropdown (top left) → **New Project**.
3. Name it anything (e.g. "Job Search Dashboard") → **Create**.
4. Make sure the new project is selected in the dropdown.

## 2. Enable the APIs

1. In the left sidebar, go to **APIs & Services → Library**.
2. Search for **Google Sheets API** → open it → **Enable**.
3. Search for **Gmail API** → open it → **Enable**.

## 3. Configure the OAuth consent screen

1. Go to **APIs & Services → OAuth consent screen**.
2. User type: **External** → **Create**.
3. Fill in the app name, your email as support email and developer contact
   → **Save and Continue** through Scopes (skip, we request scopes in
   code) → **Save and Continue**.
4. On the **Test users** step, click **Add users** and add your own Google
   account email → **Save and Continue**.
5. Your app will stay in "Testing" mode, which is fine — only you can sign
   in, and that's all this project needs.

## 4. Create an OAuth client ID

1. Go to **APIs & Services → Credentials**.
2. Click **Create Credentials → OAuth client ID**.
3. Application type: **Desktop app**.
4. Name it anything → **Create**.
5. Click **Download JSON** on the credential you just created.

## 5. Save the credentials file

1. Move the downloaded file into this project at:
   ```
   .secrets/credentials.json
   ```
   (create the `.secrets/` folder if it doesn't exist — it's already in
   `.gitignore`, so it will never be committed).

## 6. Install and sign in

```bash
npm install
cp .env.example .env.local   # if you haven't already
npm run auth
```

This opens a browser tab for Google sign-in. Approve access to Google
Sheets and Gmail (read-only). Once you approve, the terminal prints:

```
Auth OK as you@example.com
```

and saves a token to `.secrets/token.json`. Your email is also
backfilled into `.env.local` as `MY_EMAIL` if it was blank.

## 7. Verify

```bash
npm run dev
```

Then visit `http://localhost:3000/api/health` — it should return:

```json
{ "sheets": "ok", "gmail": "ok", "email": "you@example.com" }
```

## 8. Run migration and sync, then start the app

```bash
npm run migrate            # dry run — prints what it would change
npm run migrate -- --apply # actually adds columns / normalizes statuses
npm run sync                # one-off sync against Gmail
npm run start:all           # starts the built app (run `npm run build` first); it syncs by itself
```

The app syncs Gmail into the sheet by itself while it is running, in both
`npm run dev` and `npm start`: a scheduler starts with the server (via
`instrumentation.ts`), runs 15 seconds after startup, then on `SYNC_CRON`
(default every 15 minutes). The dashboard also reloads its data every 2 minutes,
so new replies appear without a click. The **Sync now** button and the scheduler
share one guarded run, so they never overlap. Look for `[auto-sync]` lines in the
server output.

## Running the sync without the app

`npm run sync:daily` (`scripts/sync-daily.ts`) is only needed if you want syncing while the app is not running. It is a long-running process:
it schedules `runSync` on the cron expression in `SYNC_CRON` (interpreted
in `TZ_NAME`, both in `.env.local`), runs it once immediately on startup,
and logs each run's summary to stdout. It keeps running as long as the
process does.

If you'd rather not keep a long-running process around, you can instead
run `npm run sync` on a schedule you manage yourself:

- **macOS (launchd)** — create
  `~/Library/LaunchAgents/com.jobsearchdashboard.sync.plist`:

  ```xml
  <?xml version="1.0" encoding="UTF-8"?>
  <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
    "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
  <plist version="1.0">
  <dict>
    <key>Label</key><string>com.jobsearchdashboard.sync</string>
    <key>ProgramArguments</key>
    <array>
      <string>/usr/bin/env</string>
      <string>npm</string>
      <string>run</string>
      <string>sync</string>
    </array>
    <key>WorkingDirectory</key><string>/absolute/path/to/this/project</string>
    <key>StartCalendarInterval</key>
    <dict><key>Hour</key><integer>9</integer><key>Minute</key><integer>0</integer></dict>
    <key>StandardOutPath</key><string>/absolute/path/to/this/project/logs/launchd-sync.log</string>
    <key>StandardErrorPath</key><string>/absolute/path/to/this/project/logs/launchd-sync.log</string>
  </dict>
  </plist>
  ```

  Then: `launchctl load ~/Library/LaunchAgents/com.jobsearchdashboard.sync.plist`.
  Match `Hour`/`Minute` to your `SYNC_CRON` setting.

- **Linux (cron)** — `crontab -e` and add a line matching your
  `SYNC_CRON` (crontab syntax is the same five fields), e.g. for
  `0 9 * * *`:

  ```
  0 9 * * * cd /absolute/path/to/this/project && /usr/bin/npm run sync >> logs/cron-sync.log 2>&1
  ```

- **Windows (Task Scheduler)** — open Task Scheduler → **Create Task** →
  Trigger: **Daily** at the time matching `SYNC_CRON` → Action: **Start a
  program**, Program/script `npm.cmd`, Arguments `run sync`, "Start in"
  set to this project's absolute path.

## Troubleshooting

- **"Missing .secrets/credentials.json"** — repeat step 5.
- **"Google sign-in expired — run `npm run auth`"** — your token expired or
  was revoked; just run `npm run auth` again.
- **Google blocks sign-in with "app isn't verified"** — expected for a
  personal project in Testing mode. Click **Advanced → Go to (app name)
  (unsafe)**. It's only unsafe in the sense that Google hasn't reviewed
  it; you wrote the code, you know what it does.
- **403 / quota errors on the Sheets or Gmail API** — the APIs may need a
  minute to finish enabling after step 2, or the project selected when
  creating credentials differs from the one where you enabled the APIs.
