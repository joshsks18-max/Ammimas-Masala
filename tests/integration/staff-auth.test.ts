// Server-side authorization: every staff action re-checks session, MFA and role.
import { beforeAll, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { name: k, value: jar.get(k)! } : undefined),
    set: (k: string, v: string) => jar.set(k, v),
    delete: (k: string) => jar.delete(k),
  }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({ redirect: (u: string) => { throw new Error("REDIRECT " + u); }, notFound: () => { throw new Error("NOT_FOUND"); } }));

import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/tokens";
import { COOKIE } from "@/lib/auth/session";
import * as A from "@/lib/staff-actions";
import { rateLimit, RateLimitError } from "@/lib/ratelimit";
import { checkout, pay, sendWebhook, GHEE_1KG, setStock } from "./helpers";

async function signInAs(email: string, mfaVerified = true) {
  const u = await db.staffUser.findUniqueOrThrow({ where: { email } });
  const token = randomToken();
  await db.staffSession.create({ data: { tokenHash: sha256(token), userId: u.id, mfaVerified, expiresAt: new Date(Date.now() + 3600000) } });
  jar.set(COOKIE, token);
}

let paidOrderId = "";
beforeAll(async () => {
  await setStock(GHEE_1KG, 5);
  const r = await checkout([{ variantId: GHEE_1KG, optionIds: [], quantity: 1 }]);
  await sendWebhook((await pay(r.providerOrderId, "success")).paymentId, "payment.captured");
  paidOrderId = r.order.id;
});

describe("staff authorization", () => {
  it("no session → every action refused", async () => {
    jar.clear();
    expect(await A.togglePause(true)).toMatchObject({ ok: false });
    expect(await A.acceptOrder(paidOrderId, "2030-01-01T10:00", "")).toMatchObject({ ok: false });
  });

  it("password-only session (MFA not completed) → refused", async () => {
    await signInAs("kitchen@ammima.test", false);
    expect(await A.setVariantAvailability(GHEE_1KG, true, "")).toMatchObject({ ok: false });
  });

  it("kitchen staff can run the kitchen but cannot do owner-only actions", async () => {
    await signInAs("kitchen@ammima.test");
    expect(await A.setVariantAvailability(GHEE_1KG, false, "5")).toEqual({ ok: true });
    expect(await A.acceptOrder(paidOrderId, "2030-01-01T10:00", "")).toEqual({ ok: true });
    const ownerOnly = await Promise.all([
      A.setVariantPrice(GHEE_1KG, "1"),
      A.cancelAndRefund(paidOrderId, "testing"),
      A.approveContent("APPROVE"),
      A.addStaff("new@ammima.test", "New", "a-very-long-password-1"),
      A.saveStoreSettings({ orderingPaused: false, pauseMessage: "", pickupEnabled: true, deliveryEnabled: true, pickupAddress: "x x x x x", contactPhone: "+91 1", contactEmail: "a@b.co", hours: {} }),
      A.addClosure("2030-01-01", "test"),
      A.resetStaffAccess("anyone", "a-very-long-password-2"),
    ]);
    for (const r of ownerOnly) expect(r).toEqual({ ok: false, error: "Only the owner can do this." });
    const v = await db.productVariant.findUniqueOrThrow({ where: { id: GHEE_1KG } });
    expect(v.pricePaise).toBe(85000);
    expect((await db.order.findUniqueOrThrow({ where: { id: paidOrderId } })).status).toBe("ACCEPTED");
  });

  it("owner can change prices and cancel+refund", async () => {
    await signInAs("owner@ammima.test");
    expect(await A.setVariantPrice(GHEE_1KG, "975")).toEqual({ ok: true });
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: GHEE_1KG } })).pricePaise).toBe(97500);
    await A.setVariantPrice(GHEE_1KG, "850");
    const r = await A.cancelAndRefund(paidOrderId, "Out of stock");
    expect(r.ok).toBe(true);
    expect((await db.order.findUniqueOrThrow({ where: { id: paidOrderId } })).status).toBe("REFUNDED");
    expect(await db.auditLog.count({ where: { action: "ORDER_CANCEL_REFUND", targetId: paidOrderId } })).toBe(1);
  });

  it("owner can reset a staff member: new password, MFA re-enrolment, signed out everywhere", async () => {
    const kitchen = await db.staffUser.findUniqueOrThrow({ where: { email: "kitchen@ammima.test" } });
    await db.staffSession.create({ data: { tokenHash: sha256(randomToken()), userId: kitchen.id, mfaVerified: true, expiresAt: new Date(Date.now() + 3600000) } });
    await db.staffUser.update({ where: { id: kitchen.id }, data: { totpEnabled: true } });
    await signInAs("owner@ammima.test");
    expect(await A.resetStaffAccess(kitchen.id, "short")).toMatchObject({ ok: false });
    expect(await A.resetStaffAccess(kitchen.id, "a-fresh-temporary-pass-4")).toMatchObject({ ok: true });
    const after = await db.staffUser.findUniqueOrThrow({ where: { id: kitchen.id } });
    expect(after.totpEnabled).toBe(false);
    expect(after.passwordHash).not.toBe(kitchen.passwordHash);
    expect(await db.staffSession.count({ where: { userId: kitchen.id } })).toBe(0);
  });

  it("status can't be double-advanced from two phones", async () => {
    await signInAs("kitchen@ammima.test");
    const r = await checkout([{ variantId: GHEE_1KG, optionIds: [], quantity: 1 }]);
    await sendWebhook((await pay(r.providerOrderId, "success")).paymentId, "payment.captured");
    const [a, b] = await Promise.all([A.acceptOrder(r.order.id, "2030-01-01T10:00", ""), A.acceptOrder(r.order.id, "2030-01-01T11:00", "")]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(await db.orderEvent.count({ where: { orderId: r.order.id, status: "ACCEPTED" } })).toBe(1);
  });
});

describe("rate limiting", () => {
  it("blocks after the limit within a window", async () => {
    for (let i = 0; i < 3; i++) await rateLimit("t", "1.2.3.4", 3, 60);
    await expect(rateLimit("t", "1.2.3.4", 3, 60)).rejects.toBeInstanceOf(RateLimitError);
    await expect(rateLimit("t", "5.6.7.8", 3, 60)).resolves.toBeUndefined();
  });
});
