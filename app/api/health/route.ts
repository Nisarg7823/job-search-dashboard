import { NextResponse } from "next/server";
import { AuthError, getAuthorizedClient } from "@/lib/google/auth";
import { checkSheetsReachable } from "@/lib/google/sheets";
import { checkGmailReachable } from "@/lib/google/gmail";

export async function GET() {
  let client;
  try {
    client = getAuthorizedClient();
  } catch (err) {
    const message = err instanceof AuthError ? err.message : "Google sign-in expired — run `npm run auth`";
    return NextResponse.json({ sheets: "error", gmail: "error", error: message }, { status: 401 });
  }

  const [sheets, gmail] = await Promise.all([checkSheetsReachable(client), checkGmailReachable(client)]);

  const body = {
    sheets: sheets.ok ? "ok" : "error",
    gmail: gmail.ok ? "ok" : "error",
    email: gmail.ok ? gmail.email : undefined,
    errors: {
      ...(sheets.ok ? {} : { sheets: sheets.error }),
      ...(gmail.ok ? {} : { gmail: gmail.error }),
    },
  };

  const status = sheets.ok && gmail.ok ? 200 : 502;
  return NextResponse.json(body, { status });
}
