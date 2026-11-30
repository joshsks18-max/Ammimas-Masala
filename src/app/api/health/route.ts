import { sql } from "drizzle-orm";
import { db } from "@/db";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Uptime-monitor endpoint (point UptimeRobot/Better Stack at it; alert on non-200).
 * 503 when the DB is down, a critical alert is open (e.g. a paid order not reaching the kitchen),
 * or the background sweep hasn't run for 10 minutes. Exposes counts only — no personal data.
 */
export async function GET() {
  try {
    const r = await db.execute<{ critical: number; unacked: number; stuck_emails: number; heartbeat: Date | null }>(sql`
      select
        (select count(*)::int from alerts where resolved_at is null and severity = 'critical') as critical,
        (select count(*)::int from orders where status = 'PAID' and kitchen_released_at < now() - interval '30 minutes') as unacked,
        (select count(*)::int from notifications where status = 'dead' and kind <> 'alert' and created_at > now() - interval '7 days') as stuck_emails,
        (select window_start from rate_limits where key = 'sweep:heartbeat') as heartbeat`);
    const row = r.rows[0];
    const sweepStale = !row.heartbeat || Date.now() - new Date(row.heartbeat).getTime() > 10 * 60_000;
    const healthy = row.critical === 0 && row.unacked === 0 && !sweepStale;
    return json({ ok: healthy, db: "up", criticalAlerts: row.critical, paidOrdersUnacknowledged: row.unacked, deadEmails: row.stuck_emails, sweepStale }, healthy ? 200 : 503);
  } catch {
    return json({ ok: false, db: "down" }, 503);
  }
}
