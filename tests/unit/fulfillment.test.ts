import { describe, expect, it } from "vitest";
import { lookupPincode } from "@/lib/pincode";
import { quoteDelivery, storeStatus, pickupSlots, isValidPickupSlot, dispatchDate } from "@/lib/fulfillment";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { istDate, istParts } from "@/lib/time";

const S = DEFAULT_SETTINGS;
// Monday 1 Dec 2025, 11:00 IST
const MON_11 = istDate("2025-12-01", "11:00");

describe("PIN code validation", () => {
  it("maps prefixes to regions", () => {
    expect(lookupPincode("600040")).toEqual({ ok: true, pincode: "600040", region: "Tamil Nadu" });
    expect(lookupPincode("110001")).toMatchObject({ ok: true, region: "Delhi" });
    expect(lookupPincode("403001")).toMatchObject({ ok: true, region: "Goa" });
    expect(lookupPincode("744101")).toMatchObject({ ok: true, region: "Andaman & Nicobar Islands" });
  });
  it("rejects malformed and APO/FPO codes", () => {
    expect(lookupPincode("06004").ok).toBe(false);
    expect(lookupPincode("060040").ok).toBe(false);
    expect(lookupPincode("abcdef").ok).toBe(false);
    expect(lookupPincode("901234").ok).toBe(false);
  });
});

describe("delivery quotes", () => {
  it("Chennai is free with 1–2 day ETA", () => {
    const q = quoteDelivery(S, [], "600040", 50000, MON_11);
    expect(q.ok && q.zone.key).toBe("chennai");
    expect(q.ok && q.feePaise).toBe(0);
  });
  it("charges the remote-zone fee below the threshold and waives it above", () => {
    const low = quoteDelivery(S, [], "799001", 50000, MON_11);
    const high = quoteDelivery(S, [], "799001", 250000, MON_11);
    expect(low.ok && low.feePaise).toBe(15000);
    expect(high.ok && high.feePaise).toBe(0);
  });
  it("falls back to rest of India", () => {
    const q = quoteDelivery(S, [], "560001", 50000, MON_11);
    expect(q.ok && q.zone.key).toBe("rest-of-india");
  });
  it("respects blocked prefixes", () => {
    const q = quoteDelivery({ ...S, delivery: { ...S.delivery, blockedPrefixes: ["56"] } }, [], "560001", 1, MON_11);
    expect(q.ok).toBe(false);
  });
  it("dispatches same day before cutoff, next open day after (skipping Sunday)", () => {
    expect(istParts(dispatchDate(S, [], MON_11)!).dateKey).toBe("2025-12-01");
    expect(istParts(dispatchDate(S, [], istDate("2025-12-01", "15:00"))!).dateKey).toBe("2025-12-02");
    expect(istParts(dispatchDate(S, [], istDate("2025-12-06", "16:00"))!).dateKey).toBe("2025-12-08"); // Sat after cutoff → Mon
  });
  it("skips closure days for dispatch", () => {
    expect(istParts(dispatchDate(S, [{ day: "2025-12-01", reason: "Festival", blockAllOrders: false }], MON_11)!).dateKey).toBe("2025-12-02");
  });
});

describe("opening hours & pickup", () => {
  it("open during hours, closed outside but still accepting orders", () => {
    expect(storeStatus(S, [], MON_11)).toMatchObject({ openNow: true, orderingOpen: true });
    expect(storeStatus(S, [], istDate("2025-12-01", "21:00"))).toMatchObject({ openNow: false, orderingOpen: true });
  });
  it("paused ordering and full closures block checkout", () => {
    expect(storeStatus({ ...S, orderingPaused: true }, [], MON_11).orderingOpen).toBe(false);
    expect(storeStatus(S, [{ day: "2025-12-01", reason: "Pongal", blockAllOrders: true }], MON_11).orderingOpen).toBe(false);
  });
  it("pickup slots respect lead time, hours and closures", () => {
    const slots = pickupSlots(S, [], MON_11);
    expect(new Date(slots[0].start).getTime()).toBeGreaterThanOrEqual(MON_11.getTime() + S.pickup.leadMinutes * 60_000);
    expect(slots.some((s) => istParts(new Date(s.start)).dow === 0)).toBe(false); // no Sunday slots
    const closed = pickupSlots(S, [{ day: "2025-12-01", reason: "x", blockAllOrders: false }], MON_11);
    expect(closed.some((s) => istParts(new Date(s.start)).dateKey === "2025-12-01")).toBe(false);
    expect(isValidPickupSlot(S, [], slots[0].start, MON_11)).toBe(true);
    expect(isValidPickupSlot(S, [], istDate("2025-12-01", "11:30").toISOString(), MON_11)).toBe(false);
  });
});
