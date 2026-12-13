// "Check again" — asks the payment provider directly about a pending order.
import { NextResponse } from "next/server";
import { findOrderByToken } from "@/lib/orders/lookup";
import { paymentProvider } from "@/lib/payments";
import { processProviderPayment } from "@/lib/orders/payment";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { handleError, sameOrigin } from "@/lib/http";

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    if (!sameOrigin(req)) return NextResponse.json({ error: "Bad origin" }, { status: 403 });
    await rateLimit("refresh", clientIp(req.headers), 30, 60);
    const order = await findOrderByToken((await params).token);
    if (!order) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (order.status === "PENDING_PAYMENT" || order.status === "EXPIRED") {
      for (const pay of order.payments) {
        const list = await paymentProvider().listOrderPayments(pay.providerOrderId);
        const best = list.find((x) => x.status === "captured") ?? list.find((x) => x.status === "authorized") ?? list.at(-1);
        if (best) await processProviderPayment(best, "poll");
      }
    }
    const fresh = await findOrderByToken((await params).token);
    return NextResponse.json({ status: fresh!.status });
  } catch (e) {
    return handleError(e);
  }
}
