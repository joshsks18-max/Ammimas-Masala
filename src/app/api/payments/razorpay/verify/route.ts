import { NextResponse } from "next/server";
import { z } from "zod";
import { fetchPayment, verifyCheckoutSignature } from "@/lib/razorpay";
import { markFailed, markPaid } from "@/lib/orders";
import { q } from "@/lib/db";

const Body = z.object({
  razorpay_order_id: z.string().min(5).max(60),
  razorpay_payment_id: z.string().min(5).max(60).optional(),
  razorpay_signature: z.string().min(10).max(200).optional(),
  failed: z.boolean().optional(),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const b = parsed.data;

  if (b.failed) {
    await markFailed(b.razorpay_order_id);
    return NextResponse.json({ ok: false });
  }
  if (!b.razorpay_payment_id || !b.razorpay_signature ||
      !verifyCheckoutSignature(b.razorpay_order_id, b.razorpay_payment_id, b.razorpay_signature)) {
    return NextResponse.json({ error: "We couldn't verify this payment." }, { status: 400 });
  }

  // Belt and braces: confirm amount and status with Razorpay before marking the order paid.
  const [order] = await q<{ total_paise: number }>("SELECT total_paise FROM orders WHERE razorpay_order_id = $1", [b.razorpay_order_id]);
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const payment = await fetchPayment(b.razorpay_payment_id);
  if (payment.order_id !== b.razorpay_order_id || payment.amount !== order.total_paise || !["captured", "authorized"].includes(payment.status)) {
    return NextResponse.json({ error: "Payment details didn't match this order." }, { status: 400 });
  }
  const orderId = await markPaid(b.razorpay_order_id, b.razorpay_payment_id);
  return NextResponse.json({ ok: true, orderId });
}
