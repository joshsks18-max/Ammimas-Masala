import { env } from "@/lib/env";
import { json } from "@/lib/http";
import { safeEqual } from "@/lib/crypto";
import { runSweep } from "@/lib/sweep";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Background maintenance — call every 1–2 minutes from a scheduler (Vercel Schedules/cron, Netlify scheduled
 * function, or any external cron) with `Authorization: Bearer $CRON_SECRET`.
 */
async function run(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!safeEqual(auth, `Bearer ${env.cronSecret()}`)) return json({ error: "unauthorized" }, 401);
  return json(await runSweep());
}
export const GET = run;
export const POST = run;
