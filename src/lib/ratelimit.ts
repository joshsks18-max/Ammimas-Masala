import "server-only";
import { headers } from "next/headers";
import { q } from "./db";

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

/** Fixed-window limiter stored in the database, so it holds across serverless instances. */
export async function rateLimit(bucket: string, limit: number, windowSec: number) {
  const key = `${bucket}:${await clientIp()}`;
  const [row] = await q<{ hits: number }>(
    `INSERT INTO rate_limits (key, window_start, hits) VALUES ($1, now(), 1)
     ON CONFLICT (key) DO UPDATE SET
       hits = CASE WHEN rate_limits.window_start < now() - make_interval(secs => $2::int) THEN 1 ELSE rate_limits.hits + 1 END,
       window_start = CASE WHEN rate_limits.window_start < now() - make_interval(secs => $2::int) THEN now() ELSE rate_limits.window_start END
     RETURNING hits`,
    [key, windowSec],
  );
  return row.hits <= limit;
}
