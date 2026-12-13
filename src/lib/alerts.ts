// Operational alerts (failed payment processing, paid orders not reaching the kitchen, email failures).
// Messages carry order references only — never customer details.
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { env } from "./env";
import { log } from "./log";
import { sendMail } from "./notify/mailer";

export type AlertKind =
  | "PAYMENT_PROCESSING_FAILED"
  | "PAYMENT_MISMATCH"
  | "WEBHOOK_SIGNATURE_INVALID"
  | "PAID_ORDER_NOT_ACCEPTED"
  | "CAPTURED_BUT_NOT_RELEASED"
  | "REFUND_REQUIRED"
  | "REFUND_FAILED"
  | "EMAIL_FAILED"
  | "DUPLICATE_PAYMENT";

export async function raiseAlert(kind: AlertKind, dedupeKey: string, message: string, orderId?: string) {
  try {
    await db.alert.create({ data: { kind, dedupeKey: `${kind}:${dedupeKey}`, message, orderId } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return; // already raised
    throw e;
  }
  log.error("alert", { kind, message });
  await notifyAlert(kind, message).catch((e) => log.error("alert notify failed", { err: String(e) }));
}

async function notifyAlert(kind: string, message: string) {
  const e = env();
  const text = `[Ammima's Masala] ${kind}: ${message}\nOpen the staff dashboard: ${e.APP_URL}/staff/alerts`;
  if (e.ALERT_WEBHOOK_URL) {
    await fetch(e.ALERT_WEBHOOK_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(8000) });
  }
  if (e.ALERT_EMAIL) await sendMail({ to: e.ALERT_EMAIL, subject: `Alert: ${kind}`, text, html: `<pre>${escapeHtml(text)}</pre>` });
  await db.alert.updateMany({ where: { kind, notifiedAt: null }, data: { notifiedAt: new Date() } });
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
