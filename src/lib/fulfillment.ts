/** Pure fulfillment rules: opening hours, closures, pickup slots, delivery zones & fees. */
import type { Settings, DeliveryZone } from "./settings";
import { DAY_KEYS, istParts, istDate, addIstDays, fmtDay, fmtTime } from "./time";
import { lookupPincode, matchesPrefix } from "./pincode";

export type Closure = { day: string; reason: string; blockAllOrders: boolean };

export type StoreStatus = {
  openNow: boolean;
  orderingOpen: boolean;
  /** Human line, e.g. "Open now · until 7:00 pm" */
  headline: string;
  reason?: string;
};

function intervalsFor(settings: Settings, dateKey: string, closures: Closure[]) {
  if (closures.some((c) => c.day === dateKey)) return [];
  const dow = istParts(istDate(dateKey, "12:00")).dow;
  return settings.hours[DAY_KEYS[dow]] ?? [];
}

export function storeStatus(settings: Settings, closures: Closure[], now = new Date()): StoreStatus {
  const today = istParts(now).dateKey;
  const todayClosure = closures.find((c) => c.day === today);
  if (settings.orderingPaused) {
    return { openNow: false, orderingOpen: false, headline: "Online ordering is paused", reason: settings.pausedMessage };
  }
  if (todayClosure?.blockAllOrders) {
    return { openNow: false, orderingOpen: false, headline: `Closed today — ${todayClosure.reason}`, reason: todayClosure.reason };
  }
  const ivs = intervalsFor(settings, today, closures);
  for (const [o, c] of ivs) {
    const open = istDate(today, o), close = istDate(today, c);
    if (now >= open && now < close) {
      return { openNow: true, orderingOpen: true, headline: `Kitchen open now · until ${fmtTime(close)}` };
    }
  }
  const next = nextOpening(settings, closures, now);
  return {
    openNow: false,
    orderingOpen: true,
    headline: next ? `Kitchen opens ${sameDay(next, now) ? "today" : fmtDay(next)} at ${fmtTime(next)} · online orders open 24/7` : "Kitchen closed · online orders open 24/7",
    reason: todayClosure?.reason,
  };
}

function sameDay(a: Date, b: Date) { return istParts(a).dateKey === istParts(b).dateKey; }

export function nextOpening(settings: Settings, closures: Closure[], now = new Date()): Date | null {
  const today = istParts(now).dateKey;
  for (let i = 0; i < 14; i++) {
    const day = addIstDays(today, i);
    for (const [o] of intervalsFor(settings, day, closures)) {
      const open = istDate(day, o);
      if (open > now) return open;
    }
  }
  return null;
}

export type PickupSlot = { start: string; label: string; dayLabel: string };

export function pickupSlots(settings: Settings, closures: Closure[], now = new Date()): PickupSlot[] {
  if (!settings.pickup.enabled) return [];
  const earliest = new Date(now.getTime() + settings.pickup.leadMinutes * 60_000);
  const today = istParts(now).dateKey;
  const out: PickupSlot[] = [];
  for (let i = 0; i < settings.pickup.daysAhead + 7 && out.length < 60; i++) {
    const day = addIstDays(today, i);
    const ivs = intervalsFor(settings, day, closures);
    for (const [o, c] of ivs) {
      const close = istDate(day, c);
      for (let t = istDate(day, o); t.getTime() + settings.pickup.slotMinutes * 60_000 <= close.getTime(); t = new Date(t.getTime() + settings.pickup.slotMinutes * 60_000)) {
        if (t < earliest) continue;
        const end = new Date(t.getTime() + settings.pickup.slotMinutes * 60_000);
        out.push({ start: t.toISOString(), dayLabel: fmtDay(t), label: `${fmtTime(t)} – ${fmtTime(end)}` });
      }
    }
    const distinctDays = new Set(out.map((s) => s.dayLabel)).size;
    if (distinctDays >= settings.pickup.daysAhead) break;
  }
  return out;
}

export function isValidPickupSlot(settings: Settings, closures: Closure[], startIso: string, now = new Date()): boolean {
  return pickupSlots(settings, closures, now).some((s) => s.start === startIso);
}

export type DeliveryQuote =
  | { ok: true; pincode: string; region: string; zone: DeliveryZone; feePaise: number; dispatchDate: Date; etaLabel: string; promisedLabel: string }
  | { ok: false; error: string };

/** Next dispatch day: today if open and before the cutoff, otherwise the next open kitchen day. */
export function dispatchDate(settings: Settings, closures: Closure[], now = new Date()): Date | null {
  const today = istParts(now).dateKey;
  for (let i = 0; i < 21; i++) {
    const day = addIstDays(today, i);
    const ivs = intervalsFor(settings, day, closures);
    if (!ivs.length) continue;
    if (i === 0 && now >= istDate(day, settings.delivery.dispatchCutoff)) continue;
    return istDate(day, ivs[ivs.length - 1][1]);
  }
  return null;
}

export function quoteDelivery(settings: Settings, closures: Closure[], pincodeRaw: string, subtotalPaise: number, now = new Date()): DeliveryQuote {
  if (!settings.delivery.enabled) return { ok: false, error: "Delivery is currently unavailable. Please choose pickup." };
  const pin = lookupPincode(pincodeRaw);
  if (!pin.ok) return pin;
  if (matchesPrefix(pin.pincode, settings.delivery.blockedPrefixes)) {
    return { ok: false, error: `Sorry, we don't deliver to ${pin.pincode} yet.` };
  }
  const zone = settings.delivery.zones.find((z) => z.prefixes.length === 0 || matchesPrefix(pin.pincode, z.prefixes));
  if (!zone) return { ok: false, error: `Sorry, we don't deliver to ${pin.pincode} yet.` };
  const feePaise = zone.freeAbovePaise !== null && subtotalPaise >= zone.freeAbovePaise ? 0 : zone.feePaise;
  const dispatch = dispatchDate(settings, closures, now);
  if (!dispatch) return { ok: false, error: "We're not dispatching orders in the next few weeks. Please check back soon." };
  const [a, b] = zone.etaDays;
  const etaLabel = a === b ? `${a} days` : `${a}–${b} days`;
  return {
    ok: true, pincode: pin.pincode, region: pin.region, zone, feePaise, dispatchDate: dispatch, etaLabel,
    promisedLabel: `Dispatch by ${fmtDay(dispatch)} · delivery in ${etaLabel} after dispatch`,
  };
}
