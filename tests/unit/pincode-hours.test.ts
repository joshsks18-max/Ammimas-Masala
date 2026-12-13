import { describe, expect, it } from "vitest";
import { matchZone, stateHint, zoneFee } from "@/lib/pincode";
import { dispatchDate, isOpenNow, istInstant, pickupSlots, type HoursConfig } from "@/lib/hours";

const zones = [
  { name: "Chennai", pincodePrefixes: ["600", "601"], feePaise: 0, freeAboveSubtotalPaise: null, etaDaysMin: 1, etaDaysMax: 2, active: true },
  { name: "TN", pincodePrefixes: ["60", "61"], feePaise: 4000, freeAboveSubtotalPaise: 49900, etaDaysMin: 2, etaDaysMax: 4, active: true },
  { name: "India", pincodePrefixes: ["*"], feePaise: 6000, freeAboveSubtotalPaise: 49900, etaDaysMin: 3, etaDaysMax: 7, active: true },
];

describe("delivery service area", () => {
  it("longest prefix wins", () => {
    expect(matchZone("600028", zones)).toMatchObject({ ok: true, zone: { name: "Chennai" } });
    expect(matchZone("641001", zones)).toMatchObject({ ok: true, zone: { name: "India" } }); // 64 not in TN list here → rest of India
    expect(matchZone("611001", zones)).toMatchObject({ ok: true, zone: { name: "TN" } });
  });
  it("falls back to rest of India and rejects bad / APS PINs", () => {
    expect(matchZone("110001", zones)).toMatchObject({ ok: true, zone: { name: "India" } });
    expect(matchZone("12345", zones)).toEqual({ ok: false, reason: "INVALID_PIN" });
    expect(matchZone("012345", zones)).toEqual({ ok: false, reason: "INVALID_PIN" });
    expect(matchZone("901234", zones)).toEqual({ ok: false, reason: "APS_PIN" });
    expect(matchZone("110001", zones.slice(0, 2))).toEqual({ ok: false, reason: "NOT_SERVICEABLE" });
  });
  it("free-delivery threshold", () => {
    expect(zoneFee(zones[2], 49800)).toBe(6000);
    expect(zoneFee(zones[2], 49900)).toBe(0);
  });
  it("state hint", () => {
    expect(stateHint("600001")).toBe("Tamil Nadu");
    expect(stateHint("605001")).toBe("Puducherry");
    expect(stateHint("744101")).toBe("Andaman & Nicobar Islands");
  });
});

const cfg: HoursConfig = {
  weeklyHours: { mon: [["10:00", "19:00"]], tue: [["10:00", "19:00"]], wed: [["10:00", "19:00"]], thu: [["10:00", "19:00"]], fri: [["10:00", "19:00"]], sat: [["10:00", "17:00"]], sun: [] },
  closures: [new Date("2026-12-01T00:00:00Z")],
  pickupLeadMinutes: 120, pickupSlotMinutes: 60, pickupDaysAhead: 2, dispatchCutoff: "14:00",
};

describe("opening hours & slots (IST)", () => {
  it("open/closed by IST time", () => {
    expect(isOpenNow(cfg, istInstant(2026, 10, 30, 11 * 60))).toBe(true); // Mon 30 Nov 11:00 IST
    expect(isOpenNow(cfg, istInstant(2026, 10, 30, 20 * 60))).toBe(false);
    expect(isOpenNow(cfg, istInstant(2026, 11, 1, 11 * 60))).toBe(false); // closure day
  });
  it("pickup slots respect lead time, hours and closures", () => {
    const now = istInstant(2026, 10, 30, 15 * 60); // Mon 15:00
    const slots = pickupSlots(cfg, now);
    expect(slots[0].start.toISOString()).toBe(istInstant(2026, 10, 30, 17 * 60).toISOString());
    expect(slots.some((s) => s.start.toISOString().startsWith("2026-12-01"))).toBe(false); // closed Tue 1 Dec
    expect(slots.every((s) => s.start > now)).toBe(true);
  });
  it("dispatch moves to next working day after cut-off, skipping Sunday and closures", () => {
    const sat = istInstant(2026, 10, 28, 15 * 60); // Sat after cutoff
    expect(dispatchDate(cfg, sat).toISOString()).toBe(istInstant(2026, 10, 30, 10 * 60).toISOString()); // Mon
    const mon = istInstant(2026, 10, 30, 15 * 60);
    expect(dispatchDate(cfg, mon).toISOString()).toBe(istInstant(2026, 11, 2, 10 * 60).toISOString()); // Wed (Tue closed)
  });
});
