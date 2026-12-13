// Transactional email outbox. Rows are written inside the same DB transaction as the order
// change, then delivered here with retries — a mail outage never loses or blocks an order.
import { Prisma } from "@prisma/client";
import { db } from "../db";
import { decrypt } from "../crypto";
import { env } from "../env";
import { log } from "../log";
import { raiseAlert, escapeHtml } from "../alerts";
import { formatINR } from "../money";
import { formatIST } from "../hours";
import { sendMail } from "./mailer";
import { STATUS_LABEL } from "../orders/status";

const BACKOFF_MIN = [1, 5, 15, 60, 180, 360, 720];
export const MAX_ATTEMPTS = BACKOFF_MIN.length + 1;

export function trackingUrl(tokenEnc: string) {
  return `${env().APP_URL}/order/${decrypt(tokenEnc)}`;
}

async function render(n: { kind: string; dedupeKey: string; orderId: string }) {
  const o = await db.order.findUniqueOrThrow({ where: { id: n.orderId }, include: { items: true, events: true } });
  const s = await db.storeSettings.findUniqueOrThrow({ where: { id: 1 } });
  const link = trackingUrl(o.trackingTokenEnc);
  const contact = `Questions? Call or WhatsApp ${s.contactPhone} or reply to ${s.contactEmail}.`;
  const wrap = (title: string, body: string) =>
    `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:auto;color:#2a1a12"><h1 style="font-family:Georgia,serif;color:#7a3e12">${escapeHtml(title)}</h1>${body}<p><a href="${link}" style="display:inline-block;background:#2f4a2c;color:#fff;padding:12px 18px;border-radius:999px;text-decoration:none">Track your order</a></p><p style="color:#6b5444;font-size:13px">${escapeHtml(contact)}<br>This private link is for you only — please don't share it.</p></div>`;

  if (n.kind === "RECEIPT") {
    const rows = o.items
      .map((i) => {
        const mods = (i.modifiers as { name: string }[]).map((m) => m.name).join(", ");
        return `<tr><td style="padding:6px 0">${i.quantity} × ${escapeHtml(i.productName)} — ${escapeHtml(i.variantLabel)}${mods ? `<br><small>${escapeHtml(mods)}</small>` : ""}</td><td style="text-align:right">${formatINR(i.lineTotalPaise)}</td></tr>`;
      })
      .join("");
    const how = o.fulfillment === "PICKUP"
      ? `Pickup from ${escapeHtml(s.pickupAddress)} — ${o.pickupSlotStart ? formatIST(o.pickupSlotStart) : ""}`
      : `Delivery to ${escapeHtml([o.addressLine1, o.city, o.state, o.pincode].filter(Boolean).join(", "))}`;
    const body = `<p>Thank you, ${escapeHtml(o.customerName)}! We've received your payment and your order <b>${o.ref}</b> is with Ammima's kitchen.</p><p>${how}</p>
<table style="width:100%;border-collapse:collapse">${rows}
<tr><td>Delivery</td><td style="text-align:right">${o.deliveryFeePaise ? formatINR(o.deliveryFeePaise) : "Free"}</td></tr>
<tr><td><b>Total paid</b></td><td style="text-align:right"><b>${formatINR(o.totalPaise)}</b></td></tr>
<tr><td colspan=2><small>Includes GST of ${formatINR(o.taxIncludedPaise)}</small></td></tr></table>`;
    const text = `Order ${o.ref} confirmed. Total paid ${formatINR(o.totalPaise)}. Track: ${link}\n${contact}`;
    return { to: o.email, subject: `Order ${o.ref} confirmed — Ammima's Masala`, html: wrap("Order confirmed", body), text };
  }
  if (n.kind === "STATUS_UPDATE") {
    const ev = o.events.find((e) => e.id === n.dedupeKey);
    const label = ev?.status ? STATUS_LABEL[ev.status] : "Order update";
    const msg = ev?.message ?? "Your order has been updated.";
    return { to: o.email, subject: `${label} — order ${o.ref}`, html: wrap(label, `<p>${escapeHtml(msg)}</p>`), text: `${label}: ${msg}\nTrack: ${link}` };
  }
  if (n.kind === "REFUND_NOTICE") {
    const body = `<p>We're very sorry — part of order <b>${o.ref}</b> sold out before your payment was confirmed, so we couldn't fulfil it. A full refund of ${formatINR(o.totalPaise)} has been started to your original payment method. Banks usually take 5–7 working days.</p>`;
    return { to: o.email, subject: `Refund for order ${o.ref}`, html: wrap("We've started your refund", body), text: `Refund started for ${o.ref}. Track: ${link}` };
  }
  throw new Error("Unknown notification kind " + n.kind);
}

export async function processOutbox(limit = 20, orderId?: string) {
  // SKIP LOCKED lets several cron runs / requests work without double-sending.
  const ids = await db.$transaction(async (tx) => {
    const rows = orderId
      ? await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Notification" WHERE status = 'PENDING' AND "nextAttemptAt" <= now() AND "orderId" = ${orderId} ORDER BY "createdAt" LIMIT ${limit} FOR UPDATE SKIP LOCKED`
      : await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Notification" WHERE status = 'PENDING' AND "nextAttemptAt" <= now() ORDER BY "createdAt" LIMIT ${limit} FOR UPDATE SKIP LOCKED`;
    // Claim: push nextAttemptAt forward so a concurrent run won't pick them up mid-send.
    if (rows.length)
      await tx.notification.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { nextAttemptAt: new Date(Date.now() + 2 * 60000) } });
    return rows.map((r) => r.id);
  });
  let sent = 0;
  for (const id of ids) {
    const n = await db.notification.findUniqueOrThrow({ where: { id } });
    try {
      const mail = await render(n);
      await sendMail(mail);
      await db.notification.update({ where: { id }, data: { status: "SENT", sentAt: new Date(), attempts: { increment: 1 }, lastError: null } });
      sent++;
    } catch (e) {
      const attempts = n.attempts + 1;
      const failed = attempts >= MAX_ATTEMPTS;
      await db.notification.update({
        where: { id },
        data: {
          attempts,
          lastError: String(e instanceof Error ? e.message : e).slice(0, 300),
          status: failed ? "FAILED" : "PENDING",
          nextAttemptAt: new Date(Date.now() + (BACKOFF_MIN[attempts - 1] ?? 720) * 60000),
        },
      });
      log.warn("email send failed", { kind: n.kind, attempts });
      if (failed) {
        const o = await db.order.findUnique({ where: { id: n.orderId }, select: { ref: true } });
        await raiseAlert("EMAIL_FAILED", n.id, `Could not email ${n.kind} for order ${o?.ref} after ${attempts} attempts. The order is safe; contact the customer manually.`, n.orderId);
      }
    }
  }
  return { attempted: ids.length, sent };
}

export async function enqueue(tx: Prisma.TransactionClient, orderId: string, kind: string, dedupeKey = "once") {
  await tx.notification.createMany({ data: [{ orderId, kind, dedupeKey }], skipDuplicates: true });
}
