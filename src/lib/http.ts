import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "./auth";
import { env } from "./env";
import { log } from "./log";

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });

/** CSRF defence for cookie-authenticated mutations: the Origin must be this site. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    const o = new URL(origin);
    const self = new URL(env.appUrl());
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    return o.host === self.host || o.host === host;
  } catch { return false; }
}

export async function readJson(req: Request, maxBytes = 32_000): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "Request too large");
  try { return JSON.parse(text); } catch { throw new HttpError(400, "Invalid JSON"); }
}

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }

/** Wraps a route handler: maps auth/validation errors to safe responses and never leaks internals. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try { return await fn(...args); }
    catch (e) {
      if (e instanceof AuthError) return json({ error: e.message }, e.status);
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      if (e instanceof ZodError) {
        const first = e.issues[0];
        return json({ error: first?.message ?? "Invalid input", field: first?.path.join(".") }, 422);
      }
      log.error("unhandled route error", { err: String((e as Error)?.message ?? e) });
      return json({ error: "Something went wrong. Please try again." }, 500);
    }
  };
}
