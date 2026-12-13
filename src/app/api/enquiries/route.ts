import { NextResponse } from "next/server";
import { createEnquiry } from "@/lib/enquiries/create";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { handleError, readJson, sameOrigin } from "@/lib/http";

export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) return NextResponse.json({ error: "Bad origin" }, { status: 403 });
    await rateLimit("enquiry", clientIp(req.headers), 8, 3600);
    const r = await createEnquiry(await readJson(req, 6000));
    if (!r.ok) return NextResponse.json({ error: r.error, field: r.field }, { status: 422 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
