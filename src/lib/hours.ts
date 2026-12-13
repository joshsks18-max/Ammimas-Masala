// Opening hours, closures, pickup slots and dispatch promises.
// India has a single time zone with no DST, so IST is a fixed UTC+05:30 offset.
export const IST_OFFSET_MIN = 330;
export const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type WeeklyHours = Partial<Record<(typeof DAYS)[number], [string, string][]>>;

export interface HoursConfig {
  weeklyHours: WeeklyHours;
  closures: Date[]; // DATE values (UTC midnight of the IST calendar date)
  pickupLeadMinutes: number;
  pickupSlotMinutes: number;
  pickupDaysAhead: number;
  dispatchCutoff: string; // "HH:MM" IST
}

/** IST calendar parts for an instant. */
export function istParts(d: Date) {
  const s = new Date(d.getTime() + IST_OFFSET_MIN * 60000);
  return { y: s.getUTCFullYear(), m: s.getUTCMonth(), day: s.getUTCDate(), dow: s.getUTCDay(), minutes: s.getUTCHours() * 60 + s.getUTCMinutes() };
}
/** Instant for an IST calendar date + minutes after midnight. */
export function istInstant(y: number, m: number, day: number, minutes: number): Date {
  return new Date(Date.UTC(y, m, day, 0, minutes) - IST_OFFSET_MIN * 60000);
}
const hm = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
};
const dateKey = (y: number, m: number, day: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

function isClosedDate(cfg: HoursConfig, y: number, m: number, day: number) {
  const k = dateKey(y, m, day);
  return cfg.closures.some((c) => c.toISOString().slice(0, 10) === k);
}

function rangesFor(cfg: HoursConfig, y: number, m: number, day: number): [number, number][] {
  if (isClosedDate(cfg, y, m, day)) return [];
  const dow = new Date(Date.UTC(y, m, day)).getUTCDay();
  return (cfg.weeklyHours[DAYS[dow]] ?? []).map(([a, b]) => [hm(a), hm(b)]);
}

export function isOpenNow(cfg: HoursConfig, now = new Date()): boolean {
  const p = istParts(now);
  return rangesFor(cfg, p.y, p.m, p.day).some(([a, b]) => p.minutes >= a && p.minutes < b);
}

export interface Slot { start: Date; label: string }

const slotFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const formatIST = (d: Date) => slotFmt.format(d);
const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });
export const formatISTDate = (d: Date) => dateFmt.format(d);

/** Collection slots from now + lead time, inside opening hours, skipping closures. */
export function pickupSlots(cfg: HoursConfig, now = new Date()): Slot[] {
  const earliest = now.getTime() + cfg.pickupLeadMinutes * 60000;
  const out: Slot[] = [];
  const p = istParts(now);
  for (let i = 0; i <= cfg.pickupDaysAhead; i++) {
    const base = new Date(Date.UTC(p.y, p.m, p.day + i));
    const y = base.getUTCFullYear(), m = base.getUTCMonth(), day = base.getUTCDate();
    for (const [a, b] of rangesFor(cfg, y, m, day)) {
      for (let t = a; t + cfg.pickupSlotMinutes <= b; t += cfg.pickupSlotMinutes) {
        const start = istInstant(y, m, day, t);
        if (start.getTime() >= earliest) out.push({ start, label: formatIST(start) });
      }
    }
  }
  return out;
}

/** Next working day (open, not closed) on which a parcel is dispatched. */
export function dispatchDate(cfg: HoursConfig, now = new Date()): Date {
  const p = istParts(now);
  const cutoff = hm(cfg.dispatchCutoff);
  for (let i = 0; i < 21; i++) {
    const base = new Date(Date.UTC(p.y, p.m, p.day + i));
    const y = base.getUTCFullYear(), m = base.getUTCMonth(), day = base.getUTCDate();
    const ranges = rangesFor(cfg, y, m, day);
    if (!ranges.length) continue;
    if (i === 0 && p.minutes >= cutoff) continue;
    return istInstant(y, m, day, Math.max(ranges[0][0], 10 * 60));
  }
  return new Date(now.getTime() + 7 * 86400000);
}

/** Calendar-day estimate for delivery after dispatch. */
export function deliveryWindow(cfg: HoursConfig, etaMin: number, etaMax: number, now = new Date()) {
  const d = dispatchDate(cfg, now);
  return { dispatch: d, from: new Date(d.getTime() + etaMin * 86400000), to: new Date(d.getTime() + etaMax * 86400000) };
}

/** IST "YYYY-MM-DDTHH:MM" for datetime-local inputs. */
export function istLocalValue(d: Date) {
  return new Date(d.getTime() + IST_OFFSET_MIN * 60000).toISOString().slice(0, 16);
}
