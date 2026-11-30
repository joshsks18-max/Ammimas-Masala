import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { sha256 } from "./crypto";

/**
 * Fixed-window rate limit stored in Postgres so it holds across serverless instances.
 * Keys are hashed, so raw IPs and emails are never stored.
 */
export async function rateLimit(bucket: string, id: string, limit: number, windowSec: number): Promise<{ ok: boolean; retryAfter: number }> {
  if (process.env.DISABLE_RATE_LIMITS === "1" && process.env.SITE_MODE !== "live") return { ok: true, retryAfter: 0 };
  const key = `${bucket}:${sha256(id).slice(0, 32)}`;
  const res = await db.execute<{ count: number; window_start: Date }>(sql`
    INSERT INTO rate_limits (key, window_start, count) VALUES (${key}, now(), 1)
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${windowSec}) THEN 1 ELSE rate_limits.count + 1 END,
      window_start = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${windowSec}) THEN now() ELSE rate_limits.window_start END
    RETURNING count, window_start`);
  const row = res.rows[0];
  const elapsed = (Date.now() - new Date(row.window_start).getTime()) / 1000;
  return { ok: row.count <= limit, retryAfter: Math.max(1, Math.ceil(windowSec - elapsed)) };
}

export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0].trim() || headers.get("x-real-ip") || "unknown";
}
