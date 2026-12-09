import { connection } from "next/server";

import { runDue } from "@/lib/notify-due";

// The daily reminders and any vote phase change nobody's visit has
// triggered yet: Vercel calls it every morning (vercel.json). A Docker
// server runs the same clock by itself (instrumentation.ts), so there it
// doesn't exist unless CRON_SECRET is set (docs/deploy.md).
//
// With CRON_SECRET set (Vercel sends it by itself as a bearer token),
// only a call that carries it runs, every time. Without it, anyone may
// call it, which is harmless (every send is claimed or deduplicated), but
// it runs at most every FORCED_GAP_MS so it can't be used to load the
// database.
const FORCED_GAP_MS = 5 * 60_000;
let lastOpenRun = 0;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!process.env.VERCEL && !secret) return new Response(null, { status: 404 });
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 });
  }
  await connection();
  const now = new Date();
  if (!secret) {
    if (now.getTime() - lastOpenRun < FORCED_GAP_MS) return Response.json({ ok: true, skipped: true });
    lastOpenRun = now.getTime();
  }
  await runDue(now, { force: true });
  return Response.json({ ok: true });
}
