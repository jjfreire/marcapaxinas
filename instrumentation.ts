// On a long-running server (Docker), check every 10 minutes for
// notifications from the clock: the daily reminders and vote phase
// changes (see lib/notify-due.ts). Vercel runs /api/cron instead.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VERCEL) return;
  const { runDue } = await import("@/lib/notify-due");
  setInterval(() => void runDue(new Date(), { force: true }).catch(() => {}), 10 * 60_000).unref();
}
