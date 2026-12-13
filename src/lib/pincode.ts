// Indian PIN code validation and delivery-zone matching.
export const PIN_RE = /^[1-8][0-9]{5}$/; // 9xxxxx are Army Postal Service PINs (not served by couriers)

const STATE_BY_PREFIX: [string, string][] = [
  ["11", "Delhi"], ["12", "Haryana"], ["13", "Haryana"], ["140", "Punjab"], ["14", "Punjab"], ["15", "Punjab"], ["160", "Chandigarh"], ["16", "Punjab"],
  ["17", "Himachal Pradesh"], ["18", "Jammu & Kashmir"], ["19", "Jammu & Kashmir"], ["194", "Ladakh"],
  ["20", "Uttar Pradesh"], ["21", "Uttar Pradesh"], ["22", "Uttar Pradesh"], ["23", "Uttar Pradesh"], ["24", "Uttarakhand"], ["25", "Uttar Pradesh"], ["26", "Uttarakhand"], ["27", "Uttar Pradesh"], ["28", "Uttar Pradesh"],
  ["30", "Rajasthan"], ["31", "Rajasthan"], ["32", "Rajasthan"], ["33", "Rajasthan"], ["34", "Rajasthan"],
  ["36", "Gujarat"], ["37", "Gujarat"], ["38", "Gujarat"], ["39", "Gujarat"], ["396", "Dadra & Nagar Haveli and Daman & Diu"],
  ["40", "Maharashtra"], ["403", "Goa"], ["41", "Maharashtra"], ["42", "Maharashtra"], ["43", "Maharashtra"], ["44", "Maharashtra"],
  ["45", "Madhya Pradesh"], ["46", "Madhya Pradesh"], ["47", "Madhya Pradesh"], ["48", "Madhya Pradesh"], ["49", "Chhattisgarh"],
  ["50", "Telangana"], ["51", "Andhra Pradesh"], ["52", "Andhra Pradesh"], ["53", "Andhra Pradesh"],
  ["56", "Karnataka"], ["57", "Karnataka"], ["58", "Karnataka"], ["59", "Karnataka"],
  ["60", "Tamil Nadu"], ["605", "Puducherry"], ["61", "Tamil Nadu"], ["62", "Tamil Nadu"], ["63", "Tamil Nadu"], ["64", "Tamil Nadu"],
  ["67", "Kerala"], ["68", "Kerala"], ["6825", "Lakshadweep"], ["69", "Kerala"],
  ["70", "West Bengal"], ["71", "West Bengal"], ["72", "West Bengal"], ["73", "West Bengal"], ["737", "Sikkim"], ["74", "West Bengal"], ["744", "Andaman & Nicobar Islands"],
  ["75", "Odisha"], ["76", "Odisha"], ["77", "Odisha"], ["78", "Assam"], ["79", "North Eastern states"],
  ["80", "Bihar"], ["81", "Bihar"], ["82", "Jharkhand"], ["83", "Jharkhand"], ["84", "Bihar"], ["85", "Bihar"],
];

/** Best-effort state hint from a PIN prefix (used for a soft hint, never to reject). */
export function stateHint(pin: string): string | null {
  let best: [string, string] | null = null;
  for (const e of STATE_BY_PREFIX) if (pin.startsWith(e[0]) && (!best || e[0].length > best[0].length)) best = e;
  return best ? best[1] : null;
}

export interface ZoneLike { name: string; pincodePrefixes: string[]; feePaise: number; freeAboveSubtotalPaise: number | null; etaDaysMin: number; etaDaysMax: number; active: boolean }

export type ZoneMatch<Z extends ZoneLike> = { ok: true; zone: Z } | { ok: false; reason: "INVALID_PIN" | "APS_PIN" | "NOT_SERVICEABLE" };

export function matchZone<Z extends ZoneLike>(pin: string, zones: Z[]): ZoneMatch<Z> {
  const p = pin.trim();
  if (/^9\d{5}$/.test(p)) return { ok: false, reason: "APS_PIN" };
  if (!PIN_RE.test(p)) return { ok: false, reason: "INVALID_PIN" };
  let best: { z: Z; len: number } | null = null;
  for (const z of zones) {
    if (!z.active) continue;
    for (const pref of z.pincodePrefixes) {
      const len = pref === "*" ? 0 : p.startsWith(pref) ? pref.length : -1;
      if (len >= 0 && (!best || len > best.len)) best = { z, len };
    }
  }
  return best ? { ok: true, zone: best.z } : { ok: false, reason: "NOT_SERVICEABLE" };
}

export function zoneFee(zone: ZoneLike, subtotalPaise: number): number {
  return zone.freeAboveSubtotalPaise !== null && subtotalPaise >= zone.freeAboveSubtotalPaise ? 0 : zone.feePaise;
}
