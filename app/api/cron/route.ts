import { connection } from "next/server";

import { runDue } from "@/lib/notify-due";

// The daily reminders and any vote phase change nobody's visit has
// triggered yet (vercel.json runs it every morning). Idempotent: every
// send is claimed or deduplicated, so it needs no secret.
export async function GET() {
  await connection();
  await runDue(new Date(), { force: true });
  return Response.json({ ok: true });
}
