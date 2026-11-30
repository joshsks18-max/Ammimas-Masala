import "server-only";
import { and, eq, lte, sql } from "drizzle-orm";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { db, schema, type Tx } from "@/db";
import { env } from "./env";
import { log } from "./log";

const MAX_ATTEMPTS = 8;

export type OutgoingEmail = {
  orderId?: string | null; kind: string; dedupeKey: string; to: string; subject: string; text: string; html: string;
};

/** Queue an email inside the caller's transaction. dedupeKey guarantees the same notification is created once. */
export async function enqueueEmail(tx: Tx | typeof db, e: OutgoingEmail) {
  await tx.insert(schema.notifications).values({
    orderId: e.orderId ?? null, kind: e.kind, dedupeKey: e.dedupeKey, toEmail: e.to, subject: e.subject, bodyText: e.text, bodyHtml: e.html,
  }).onConflictDoNothing({ target: schema.notifications.dedupeKey });
}

async function deliver(n: typeof schema.notifications.$inferSelect): Promise<void> {
  if (env.emailFailSimulation()) throw new Error("simulated email provider outage");
  const key = env.resendKey();
  if (key) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": n.dedupeKey.slice(0, 256) },
      body: JSON.stringify({ from: env.emailFrom(), to: [n.toEmail], subject: n.subject, text: n.bodyText, html: n.bodyHtml }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`email provider returned ${res.status}`);
    return;
  }
  if (env.isProd && env.siteMode() === "live") throw new Error("no email provider configured (RESEND_API_KEY)");
  // Development mailbox: emails are written to ./.mailbox for inspection (gitignored).
  const dir = path.join(process.cwd(), ".mailbox");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${Date.now()}-${n.id}-${n.kind}.json`), JSON.stringify({ to: n.toEmail, subject: n.subject, text: n.bodyText }, null, 2));
}

/** Sends due notifications. Safe to run concurrently (row locks with SKIP LOCKED). */
export async function processNotifications(limit = 20): Promise<{ sent: number; failed: number }> {
  let sent = 0, failed = 0;
  const due = await db.transaction(async (tx) => {
    const rows = await tx.select().from(schema.notifications)
      .where(and(eq(schema.notifications.status, "pending"), lte(schema.notifications.nextAttemptAt, new Date())))
      .limit(limit).for("update", { skipLocked: true });
    // Claim the rows for 2 minutes so a parallel sweep doesn't double-send.
    for (const r of rows) {
      await tx.update(schema.notifications).set({ nextAttemptAt: new Date(Date.now() + 120_000) }).where(eq(schema.notifications.id, r.id));
    }
    return rows;
  });
  for (const n of due) {
    try {
      await deliver(n);
      await db.update(schema.notifications).set({ status: "sent", sentAt: new Date(), attempts: n.attempts + 1, lastError: null }).where(eq(schema.notifications.id, n.id));
      if (n.orderId && n.kind === "receipt") {
        await db.insert(schema.orderEvents).values({ orderId: n.orderId, type: "notification", message: "Receipt email sent", actor: "system", visibleToCustomer: false });
      }
      sent++;
    } catch (e) {
      failed++;
      const attempts = n.attempts + 1;
      const dead = attempts >= MAX_ATTEMPTS;
      const backoffSec = Math.min(3600, 30 * 2 ** (attempts - 1));
      await db.update(schema.notifications).set({
        attempts, lastError: String((e as Error).message).slice(0, 300), status: dead ? "dead" : "pending",
        nextAttemptAt: new Date(Date.now() + backoffSec * 1000),
      }).where(eq(schema.notifications.id, n.id));
      log.warn("notification delivery failed", { notificationId: n.id, kind: n.kind, attempts, dead });
      if (dead && n.kind !== "alert") {
        const { raiseAlert } = await import("./alerts");
        await raiseAlert({ kind: "email_failed", severity: "warning", dedupeKey: `email_failed:${n.id}`, orderId: n.orderId, message: `Could not send ${n.kind} email for an order after ${attempts} attempts. Contact the customer by phone.` });
      }
    }
  }
  return { sent, failed };
}

export async function pendingNotificationCount() {
  const r = await db.execute<{ c: number }>(sql`select count(*)::int as c from notifications where status = 'pending'`);
  return r.rows[0].c;
}
