// Razorpay webhook receiver. Signature is verified over the exact raw body before parsing.
// Duplicate deliveries are no-ops (unique event id + idempotent processing).
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { log } from "@/lib/log";
import { raiseAlert } from "@/lib/alerts";
import { sha256 } from "@/lib/tokens";
import { verifyWebhookSignature } from "@/lib/payments/signature";
import { processProviderPayment } from "@/lib/orders/payment";
import type { ProviderPayment } from "@/lib/payments/types";

const HANDLED = new Set(["payment.captured", "payment.authorized", "payment.failed", "order.paid"]);

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 256_000) return NextResponse.json({ error: "too large" }, { status: 413 });
  const sig = req.headers.get("x-razorpay-signature");
  if (!verifyWebhookSignature(raw, sig, env().RAZORPAY_WEBHOOK_SECRET)) {
    log.warn("webhook signature invalid");
    await raiseAlert("WEBHOOK_SIGNATURE_INVALID", new Date().toISOString().slice(0, 13), "Received payment webhook(s) with an invalid signature. Check RAZORPAY_WEBHOOK_SECRET matches the dashboard.");
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }

  let body: { event?: string; payload?: { payment?: { entity?: ProviderPayment } } };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  const eventId = req.headers.get("x-razorpay-event-id") || "body:" + sha256(raw);
  const type = body.event ?? "unknown";

  // Inbox row: first delivery inserts; a redelivery of an already-processed event returns 200 immediately.
  try {
    await db.paymentWebhookEvent.create({ data: { provider: "razorpay", eventId, eventType: type } });
  } catch (e) {
    if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    const prev = await db.paymentWebhookEvent.findUnique({ where: { eventId } });
    if (prev?.processedAt) return NextResponse.json({ ok: true, duplicate: true });
  }

  if (!HANDLED.has(type) || !body.payload?.payment?.entity) {
    await db.paymentWebhookEvent.update({ where: { eventId }, data: { processedAt: new Date() } });
    return NextResponse.json({ ok: true, ignored: true });
  }

  try {
    const result = await processProviderPayment(body.payload.payment.entity, "webhook");
    await db.paymentWebhookEvent.update({ where: { eventId }, data: { processedAt: new Date(), error: null } });
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await db.paymentWebhookEvent.update({ where: { eventId }, data: { error: msg.slice(0, 300) } });
    await raiseAlert("PAYMENT_PROCESSING_FAILED", eventId, `Processing webhook ${type} failed: ${msg.slice(0, 160)}. Razorpay will retry; reconcile job is the backstop.`);
    return NextResponse.json({ error: "processing failed" }, { status: 500 }); // non-2xx → provider retries
  }
}
