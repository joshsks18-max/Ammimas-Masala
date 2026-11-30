/**
 * Optional in-process scheduler for self-hosted Node deployments and local development.
 * On serverless hosts, leave ENABLE_INPROCESS_SWEEP unset and call /api/cron/sweep from the platform scheduler.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.ENABLE_INPROCESS_SWEEP !== "1") return;
  const { runSweep } = await import("./lib/sweep");
  const everyMs = Number(process.env.SWEEP_INTERVAL_MS ?? 30_000);
  setInterval(() => { runSweep().catch(() => {}); }, everyMs).unref?.();
}
