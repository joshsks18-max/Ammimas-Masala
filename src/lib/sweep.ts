import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { sweepPendingOrders } from "./orders";
import { processNotifications } from "./notify";
import { checkUnacknowledgedOrders, raiseAlert } from "./alerts";
import { loadSettings } from "./catalog";
import { purgeExpiredSessions } from "./auth";
import { log } from "./log";

let running = false;

/** Reconcile payments, expire unpaid orders, retry emails, and raise alerts. Safe to run concurrently. */
export async function runSweep() {
  if (running) return { skipped: true };
  running = true;
  const started = Date.now();
  try {
    const settings = await loadSettings();
    const orders = await sweepPendingOrders();
    const notifications = await processNotifications(50);
    const unacknowledged = await checkUnacknowledgedOrders(settings.kitchenAckMinutes);
    await purgeExpiredSessions();
    await db.execute(sql`delete from rate_limits where window_start < now() - interval '1 day'`);
    // Heartbeat so /api/health can detect a scheduler that stopped running.
    await db.execute(sql`insert into rate_limits (key, window_start, count) values ('sweep:heartbeat', now(), 0)
      on conflict (key) do update set window_start = now()`);
    return { ok: true, orders, notifications, unacknowledged, ms: Date.now() - started };
  } catch (e) {
    log.error("sweep failed", { err: String((e as Error).message) });
    await raiseAlert({ kind: "sweep_failed", severity: "critical", dedupeKey: `sweep_failed:${new Date().toISOString().slice(0, 13)}`, message: "Background payment reconciliation failed. Paid orders may be delayed — check logs." }).catch(() => {});
    return { ok: false };
  } finally { running = false; }
}
