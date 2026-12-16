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
