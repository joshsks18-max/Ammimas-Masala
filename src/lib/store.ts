import { db } from "./db";
import { env } from "./env";
import { getSettings } from "./catalog";
import { isOpenNow, type HoursConfig, type WeeklyHours } from "./hours";

export async function hoursConfig(): Promise<HoursConfig> {
  const s = await getSettings();
  const closures = await db.closure.findMany({ where: { date: { gte: new Date(Date.now() - 86400000) } } });
  return {
    weeklyHours: s.weeklyHours as WeeklyHours,
    closures: closures.map((c) => c.date),
    pickupLeadMinutes: s.pickupLeadMinutes,
    pickupSlotMinutes: s.pickupSlotMinutes,
    pickupDaysAhead: s.pickupDaysAhead,
    dispatchCutoff: s.dispatchCutoff,
  };
}

export interface StoreStatus {
  canOrder: boolean;
  reason: string | null;
  openNow: boolean;
  isSampleContent: boolean;
  closedToday: string | null;
}

export async function storeStatus(now = new Date()): Promise<StoreStatus> {
  const s = await getSettings();
  const cfg = await hoursConfig();
  const todayKey = new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 10);
  const closure = await db.closure.findFirst({ where: { date: new Date(todayKey) } });
  const isSampleContent = !s.contentApprovedAt;
  let reason: string | null = null;
  if (s.orderingPaused) reason = s.pauseMessage || "Online ordering is paused for a short while. Please check back soon.";
  else if (isSampleContent && env().APP_ENV === "production")
    reason = "Our online store opens soon. Please contact us to order.";
  return { canOrder: !reason, reason, openNow: isOpenNow(cfg, now), isSampleContent, closedToday: closure?.reason ?? null };
}
