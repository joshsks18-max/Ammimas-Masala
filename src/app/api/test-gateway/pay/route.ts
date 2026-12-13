// Local test gateway "Pay" button handler. 404 unless PAYMENT_PROVIDER=mock outside production.
import { NextResponse } from "next/server";
import { mockGatewayEnabled } from "@/lib/env";
import { mockPay, type MockOutcome } from "@/lib/payments/mock";

export async function POST(req: Request) {
  if (!mockGatewayEnabled()) return new NextResponse(null, { status: 404 });
  const f = await req.formData();
  const orderId = String(f.get("order_id") ?? "");
  const outcome = String(f.get("outcome") ?? "") as MockOutcome | "cancel";
  if (outcome === "cancel") {
    const html = `<!doctype html><form id=f method=post action="/api/payments/callback"><input type=hidden name="error[code]" value="BAD_REQUEST_ERROR"><input type=hidden name="error[description]" value="Payment cancelled by customer"><input type=hidden name="error[metadata]" value='${JSON.stringify({ order_id: orderId }).replace(/'/g, "")}'></form><script>document.getElementById('f').submit()</script>`;
    return new NextResponse(html, { headers: { "Content-Type": "text/html" } });
  }
  if (!["success", "decline", "pending"].includes(outcome)) return NextResponse.json({ error: "bad outcome" }, { status: 400 });
  const r = await mockPay(orderId, outcome as MockOutcome, String(f.get("network") ?? "RuPay"));
  const fields: Record<string, string> =
    r.status === "failed"
      ? { "error[code]": "BAD_REQUEST_ERROR", "error[description]": "Payment declined", "error[metadata]": JSON.stringify({ order_id: orderId, payment_id: r.paymentId }) }
      : { razorpay_order_id: orderId, razorpay_payment_id: r.paymentId, razorpay_signature: r.signature };
  const inputs = Object.entries(fields).map(([k, v]) => `<input type=hidden name="${k}" value='${v.replace(/'/g, "")}'>`).join("");
  // Auto-submitting form, like Razorpay's redirect mode. Closing the tab here still completes the order via webhook.
  const html = `<!doctype html><title>Returning to store…</title><p>Returning to Ammima's Masala…</p><form id=f method=post action="/api/payments/callback">${inputs}</form><script>document.getElementById('f').submit()</script>`;
  return new NextResponse(html, { headers: { "Content-Type": "text/html" } });
}
