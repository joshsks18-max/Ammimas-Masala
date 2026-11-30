import "server-only";
import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { env } from "./env";
import { log } from "./log";
import { enqueueEmail } from "./notify";

export type AlertInput = { kind: string; severity: "critical" | "warning"; dedupeKey: string; message: string; orderId?: string | null };

/**
 * Raise an operational alert once per dedupeKey: stored for the staff dashboard and /api/health,
 * emailed to ALERT_EMAIL and POSTed to ALERT_WEBHOOK_URL (e.g. Slack/Discord/WhatsApp relay) when configured.
 * Messages must not contain customer personal data.
 */
export async function raiseAlert(a: AlertInput) {
  const inserted = await db.insert(schema.alerts).values({
    kind: a.kind, severity: a.severity, dedupeKey: a.dedupeKey, message: a.message, orderId: a.orderId ?? null,
  }).onConflictDoNothing({ target: schema.alerts.dedupeKey }).returning({ id: schema.alerts.id });
  if (!inserted.length) return;
  log.error("ALERT", { kind: a.kind, severity: a.severity, orderId: a.orderId ?? undefined });
  const to = env.alertEmail();
  if (to) {
    await enqueueEmail(db, {
      kind: "alert", dedupeKey: `alert:${inserted[0].id}`, to,
      subject: `[${a.severity.toUpperCase()}] Ammima's Masala: ${a.kind.replace(/_/g, " ")}`,
      text: `${a.message}\n\nOpen the staff dashboard: ${env.appUrl()}/staff`,
      html: `<p>${escapeHtml(a.message)}</p><p><a href="${env.appUrl()}/staff">Open the staff dashboard</a></p>`,
    });
  }
  const hook = env.alertWebhookUrl();
  if (hook) {
    fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: `[${a.severity}] ${a.kind}: ${a.message}` }), signal: AbortSignal.timeout(5000) })
      .catch((e) => log.warn("alert webhook failed", { err: String(e) }));
  }
}

export async function resolveAlert(id: number) {
  await db.update(schema.alerts).set({ resolvedAt: new Date() }).where(eq(schema.alerts.id, id));
}

export async function openAlerts() {
  return db.select().from(schema.alerts).where(isNull(schema.alerts.resolvedAt)).orderBy(sql`created_at desc`).limit(50);
}

/** Paid orders the kitchen has not acknowledged in time → alert (the "never reached the kitchen" safety net). */
export async function checkUnacknowledgedOrders(ackMinutes: number) {
  const cutoff = new Date(Date.now() - ackMinutes * 60_000);
  const stale = await db.select({ id: schema.orders.id, ref: schema.orders.ref }).from(schema.orders)
    .where(and(eq(schema.orders.status, "PAID"), lt(schema.orders.kitchenReleasedAt, cutoff)));
  for (const o of stale) {
    await raiseAlert({ kind: "paid_order_not_acknowledged", severity: "critical", dedupeKey: `unacked:${o.id}`, orderId: o.id,
      message: `Paid order ${o.ref} has not been accepted by the kitchen for over ${ackMinutes} minutes.` });
  }
  // Auto-resolve unacked alerts once the order moves on.
  await db.execute(sql`update alerts set resolved_at = now() where kind = 'paid_order_not_acknowledged' and resolved_at is null
    and order_id in (select id from orders where status <> 'PAID')`);
  return stale.length;
}

export async function criticalOpenCount() {
  const r = await db.select({ id: schema.alerts.id }).from(schema.alerts)
    .where(and(isNull(schema.alerts.resolvedAt), inArray(schema.alerts.severity, ["critical"])));
  return r.length;
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}
