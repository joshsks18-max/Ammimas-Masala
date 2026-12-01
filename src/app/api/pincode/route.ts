import { NextResponse } from "next/server";
import { PIN_RE } from "@/lib/pricing";
import { checkServiceability } from "@/lib/shiprocket";
import { getSettings } from "@/lib/settings";
import { rateLimit } from "@/lib/ratelimit";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const pin = url.searchParams.get("pin")?.trim() ?? "";
  const grams = Math.min(20000, Math.max(250, Number(url.searchParams.get("grams")) || 500));
  if (!PIN_RE.test(pin)) return NextResponse.json({ error: "Enter a valid 6-digit PIN code." }, { status: 400 });
  if (!(await rateLimit("pincode", 30, 300))) return NextResponse.json({ error: "Too many checks. Try again shortly." }, { status: 429 });
  const settings = await getSettings();
  const result = await checkServiceability(pin, settings.shipping.pickupPincode, grams / 1000);
  return NextResponse.json(result);
}
