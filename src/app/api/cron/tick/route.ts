// Scheduled every 5 minutes (vercel.json / any cron service). Protected by CRON_SECRET.
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/tokens";
import { runMaintenance } from "@/lib/orders/maintenance";
import { handleError } from "@/lib/http";

async function handle(req: Request) {
  const secret = env().CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const r = await runMaintenance();
    if (r.expired > 0) revalidatePath("/", "layout"); // released stock → refresh availability on product pages
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    return handleError(e);
  }
}
export const GET = handle;
export const POST = handle;
