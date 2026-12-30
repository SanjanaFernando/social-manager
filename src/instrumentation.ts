// Starts the in-process scheduler for direct (Facebook / Instagram / LinkedIn) scheduled posts
// when running on a long-lived Node server (`next dev` / `next start`).
// On serverless hosting, call GET /api/cron every minute instead (see README).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.DISABLE_SCHEDULER !== "true") {
    const { startScheduler } = await import("./lib/publisher");
    startScheduler();
  }
}
