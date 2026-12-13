import { NextResponse } from "next/server";
import { env } from "./env";
import { RateLimitError } from "./ratelimit";
import { log } from "./log";

/** Reject cross-site JSON posts (defence in depth on top of SameSite cookies / JSON content-type). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const allowed = new Set([new URL(env().APP_URL).origin, new URL(req.url).origin]);
  return allowed.has(origin);
}

export async function readJson(req: Request, maxBytes = 32_000): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new Error("Payload too large");
  return JSON.parse(text);
}

export function handleError(e: unknown) {
  if (e instanceof RateLimitError)
    return NextResponse.json({ error: "Too many attempts. Please wait a moment and try again." }, { status: 429, headers: { "Retry-After": String(e.retryAfterSec) } });
  log.error("request failed", { err: e instanceof Error ? e.message : String(e) });
  return NextResponse.json({ error: "Something went wrong on our side. Your cart is saved — please try again." }, { status: 500 });
}
