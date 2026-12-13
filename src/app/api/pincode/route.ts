// PIN check for product pages. Fees and days are the store's delivery-zone table (sample values until
// courier quotes are connected); the answer never promises acceptance for every product.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { matchZone, stateHint } from "@/lib/pincode";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { handleError } from "@/lib/http";

export async function GET(req: Request) {
  try {
    await rateLimit("pin", clientIp(req.headers), 60, 600);
    const pin = new URL(req.url).searchParams.get("pin") ?? "";
    const zones = await db.deliveryZone.findMany({ where: { active: true } });
    const m = matchZone(pin, zones);
    if (!m.ok) return NextResponse.json({ ok: false, reason: m.reason });
    return NextResponse.json({ ok: true, zone: m.zone.name, state: stateHint(pin), feePaise: m.zone.feePaise, etaDaysMin: m.zone.etaDaysMin, etaDaysMax: m.zone.etaDaysMax });
  } catch (e) {
    return handleError(e);
  }
}
