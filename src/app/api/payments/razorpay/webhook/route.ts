import { NextResponse } from "next/server";
import { verifyWebhookSignature } from "@/lib/razorpay";
import { markFailed, markPaid } from "@/lib/orders";

type Event = {
  event: string;
  payload?: { payment?: { entity?: { id: string; order_id: string } } };
};

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature"))) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }
  const evt = JSON.parse(raw) as Event;
  const p = evt.payload?.payment?.entity;
  if (p?.order_id) {
    if (evt.event === "payment.captured" || evt.event === "order.paid") await markPaid(p.order_id, p.id);
    else if (evt.event === "payment.failed") await markFailed(p.order_id);
  }
  return NextResponse.json({ ok: true });
}
