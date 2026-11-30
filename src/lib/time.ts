/** India Standard Time helpers. IST is UTC+05:30 with no daylight saving. */
export const IST_OFFSET_MIN = 330;
export const TZ = "Asia/Kolkata";
export const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type DayKey = (typeof DAY_KEYS)[number];

export type IstParts = { y: number; m: number; d: number; hh: number; mm: number; dow: number; dateKey: string };

export function istParts(date: Date): IstParts {
  const t = new Date(date.getTime() + IST_OFFSET_MIN * 60_000);
  const y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate();
  return {
    y, m, d, hh: t.getUTCHours(), mm: t.getUTCMinutes(), dow: t.getUTCDay(),
    dateKey: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
  };
}

/** Build a UTC Date from an IST calendar date (YYYY-MM-DD) and "HH:MM". */
export function istDate(dateKey: string, hhmm: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm) - IST_OFFSET_MIN * 60_000);
}

export function addIstDays(dateKey: string, days: number): string {
  const base = istDate(dateKey, "12:00");
  return istParts(new Date(base.getTime() + days * 86_400_000)).dateKey;
}

export function fmtIst(date: Date, opts: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, ...opts }).format(date);
}
export const fmtDay = (d: Date) => fmtIst(d, { weekday: "short", day: "numeric", month: "short" });
export const fmtTime = (d: Date) => fmtIst(d, { hour: "numeric", minute: "2-digit", hour12: true });
export const fmtDateTime = (d: Date) => fmtIst(d, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
