import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { OAuth2Client } from "google-auth-library";

const CREDENTIALS_PATH = path.join(process.cwd(), ".secrets", "credentials.json");
const TOKEN_PATH = path.join(process.cwd(), ".secrets", "token.json");

export const SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/gmail.readonly",
];

export class AuthError extends Error {}

interface GoogleClientConfig {
  client_id: string;
  client_secret: string;
}

interface CredentialsFile {
  installed?: GoogleClientConfig;
  web?: GoogleClientConfig;
}

function readCredentials(): GoogleClientConfig {
  if (!fs.existsSync(CREDENTIALS_PATH)) {
    throw new AuthError(
      `Missing ${CREDENTIALS_PATH}. Follow SETUP.md to create an OAuth Desktop client and download it there.`,
    );
  }
  const raw = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, "utf8")) as CredentialsFile;
  const config = raw.installed ?? raw.web;
  if (!config) {
    throw new AuthError(`${CREDENTIALS_PATH} has no "installed" OAuth client config.`);
  }
  return config;
}

function readSavedToken(): Record<string, unknown> | null {
  if (!fs.existsSync(TOKEN_PATH)) return null;
  return JSON.parse(fs.readFileSync(TOKEN_PATH, "utf8"));
}

function saveToken(tokens: Record<string, unknown>): void {
  fs.mkdirSync(path.dirname(TOKEN_PATH), { recursive: true });
  fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2));
}

export function hasStoredToken(): boolean {
  return fs.existsSync(TOKEN_PATH);
}

/** Client for API calls in the running app, using the token saved by `npm run auth`. */
export function getAuthorizedClient(): OAuth2Client {
  const config = readCredentials();
  const token = readSavedToken();
  if (!token) {
    throw new AuthError("Google sign-in expired — run `npm run auth`");
  }
  const client = new OAuth2Client(config.client_id, config.client_secret);
  client.setCredentials(token);
  client.on("tokens", (newTokens) => {
    saveToken({ ...token, ...newTokens });
  });
  return client;
}

function openInBrowser(url: string): void {
  const platform = process.platform;
  const command = platform === "darwin" ? "open" : platform === "win32" ? "start" : "xdg-open";
  try {
    const child = spawn(command, platform === "win32" ? ["", url] : [url], {
      shell: platform === "win32",
      stdio: "ignore",
      detached: true,
    });
    child.unref();
  } catch {
    // Best effort only — the URL is printed to the console regardless.
  }
}

/**
 * Runs the interactive OAuth consent flow on a local loopback redirect.
 * Resolves with the signed-in Gmail address once the token is saved.
 */
export async function runInteractiveAuth(): Promise<string> {
  const config = readCredentials();

  return await new Promise<string>((resolve, reject) => {
    const server = http.createServer((req, res) => {
      void (async () => {
        try {
          if (!req.url) return;
          const url = new URL(req.url, "http://127.0.0.1");
          const code = url.searchParams.get("code");
          const error = url.searchParams.get("error");
          if (error) {
            res.writeHead(400, { "Content-Type": "text/html" }).end(`<h1>Sign-in failed: ${error}</h1>`);
            server.close();
            reject(new AuthError(`Google sign-in was denied: ${error}`));
            return;
          }
          if (!code) {
            res.writeHead(400).end("Missing authorization code");
            return;
          }
          res
            .writeHead(200, { "Content-Type": "text/html" })
            .end("<h1>Signed in.</h1><p>You can close this tab and return to the terminal.</p>");
          server.close();

          const address = server.address();
          const port = typeof address === "object" && address ? address.port : 0;
          const redirectUri = `http://127.0.0.1:${port}`;

          const client = new OAuth2Client(config.client_id, config.client_secret, redirectUri);
          const { tokens } = await client.getToken({ code });
          client.setCredentials(tokens);
          saveToken(tokens as Record<string, unknown>);

          const { google } = await import("googleapis");
          const gmail = google.gmail({ version: "v1", auth: client });
          const profile = await gmail.users.getProfile({ userId: "me" });
          resolve(profile.data.emailAddress ?? "");
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      })();
    });

    server.on("error", reject);

    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      const redirectUri = `http://127.0.0.1:${port}`;
      const client = new OAuth2Client(config.client_id, config.client_secret, redirectUri);
      const authUrl = client.generateAuthUrl({
        access_type: "offline",
        prompt: "consent",
        scope: SCOPES,
      });
      console.log("Open this URL to sign in with Google:\n");
      console.log(authUrl, "\n");
      openInBrowser(authUrl);
    });
  });
}
