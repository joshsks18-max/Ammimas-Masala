import { NextResponse } from "next/server";
import { z } from "zod";
import { getOrderForCustomer } from "@/lib/orders";
import { rateLimit } from "@/lib/ratelimit";
import { shiprocketConfigured, trackAwb } from "@/lib/shiprocket";

const Body = z.object({ orderId: z.string().trim().min(6).max(30), phone: z.string().trim().regex(/^[6-9]\d{9}$/) });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter your order ID and the 10-digit mobile number used at checkout." }, { status: 400 });
  if (!(await rateLimit("track", 20, 600))) return NextResponse.json({ error: "Too many lookups. Try again in a few minutes." }, { status: 429 });
  const order = await getOrderForCustomer(parsed.data.orderId, parsed.data.phone);
  if (!order) return NextResponse.json({ error: "We couldn't find an order with that ID and mobile number." }, { status: 404 });
  let live = null;
  if (order.awb && shiprocketConfigured()) {
    live = await trackAwb(order.awb).catch(() => null);
  }
  return NextResponse.json({ order, live });
}
