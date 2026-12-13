import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { findOrderByToken } from "@/lib/orders/lookup";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { handleError, readJson, sameOrigin } from "@/lib/http";

const body = z.object({ reason: z.enum(["LATE", "INCORRECT", "DAMAGED", "OTHER"]), message: z.string().trim().min(5, "Tell us a little more").max(1000) });

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    if (!sameOrigin(req)) return NextResponse.json({ error: "Bad origin" }, { status: 403 });
    await rateLimit("contact", clientIp(req.headers), 5, 3600);
    const order = await findOrderByToken((await params).token);
    if (!order) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const parsed = body.safeParse(await readJson(req, 4000));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 422 });
    await db.contactRequest.create({ data: { orderId: order.id, ...parsed.data } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
