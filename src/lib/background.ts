import "server-only";
import { after } from "next/server";
import { log } from "./log";

/**
 * Run work after the response is sent. Inside a request, Next's `after()` keeps a serverless function
 * (e.g. on Vercel) alive until the task finishes; outside a request (scripts, tests) it runs fire-and-forget.
 */
export function background(task: () => Promise<unknown>) {
  const run = () => task().catch((e) => log.warn("background task failed", { err: String((e as Error)?.message ?? e) }));
  try { after(run); } catch { void run(); }
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
