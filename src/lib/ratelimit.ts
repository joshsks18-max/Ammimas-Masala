// Fixed-window rate limiter stored in Postgres, so limits hold across serverless instances.
import { db } from "./db";
import { sha256 } from "./tokens";

export class RateLimitError extends Error {
  constructor(public retryAfterSec: number) {
    super("Too many requests");
  }
}

export async function rateLimit(scope: string, identifier: string, max: number, windowSec: number) {
  if (process.env.RATE_LIMIT_DISABLED === "1" && process.env.APP_ENV !== "production") return;
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / (windowSec * 1000)) * windowSec * 1000);
  const key = `${scope}:${sha256(identifier).slice(0, 32)}`; // never store raw IPs / emails
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimitBucket" ("key", "windowStart", "count") VALUES (${key}, ${windowStart}, 1)
    ON CONFLICT ("key", "windowStart") DO UPDATE SET "count" = "RateLimitBucket"."count" + 1
    RETURNING "count"`;
  if (rows[0].count > max) throw new RateLimitError(Math.ceil((windowStart.getTime() + windowSec * 1000 - now) / 1000));
}

export async function pruneRateLimits() {
  await db.rateLimitBucket.deleteMany({ where: { windowStart: { lt: new Date(Date.now() - 86400000) } } });
}

export function clientIp(h: Headers): string {
  // Behind Vercel/Netlify the platform sets x-forwarded-for; first hop is the client.
  return (h.get("x-forwarded-for")?.split(",")[0] || h.get("x-real-ip") || "unknown").trim();
}
