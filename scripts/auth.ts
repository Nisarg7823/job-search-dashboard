import fs from "node:fs";
import path from "node:path";
import "../lib/env";
import { runInteractiveAuth } from "../lib/google/auth";

function backfillMyEmail(email: string): void {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  if (/^MY_EMAIL=\s*$/m.test(content)) {
    fs.writeFileSync(envPath, content.replace(/^MY_EMAIL=\s*$/m, `MY_EMAIL=${email}`));
  }
}

async function main(): Promise<void> {
  const email = await runInteractiveAuth();
  console.log(`Auth OK as ${email}`);
  backfillMyEmail(email);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
