"use server";
// Every staff mutation re-checks the session, MFA and role on the server (ASVS V4), validates input,
// and writes an audit log entry. Owner-only actions are marked OWNER.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { OrderStatus } from "@prisma/client";
import { db } from "./db";
import { staffForAction } from "./auth/session";
import { hashPassword, passwordProblems } from "./auth/password";
import { enqueue, processOutbox } from "./notify/outbox";
import { nextStatus, statusLabel } from "./orders/status";
import { refundOrder } from "./orders/payment";
import { IST_OFFSET_MIN } from "./hours";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const id = z.string().min(1).max(40);
/** "YYYY-MM-DDTHH:MM" entered in IST → Date */
const istLocal = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  .transform((s) => new Date(new Date(s + ":00Z").getTime() - IST_OFFSET_MIN * 60000));

async function audit(staffId: string, action: string, targetType: string, targetId: string, details?: object) {
  await db.auditLog.create({ data: { staffId, action, targetType, targetId, details: details ?? undefined } });
}

const NOTIFY: OrderStatus[] = ["ACCEPTED", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY", "COMPLETED"];

export async function acceptOrder(orderId: string, promised: string, message: string): Promise<ActionResult> {
  const auth = await staffForAction();
  if (!auth.ok) return auth;
  const p = z.object({ orderId: id, promised: istLocal, message: z.string().trim().max(300) }).safeParse({ orderId, promised, message });
  if (!p.success) return { ok: false, error: "Enter a valid promised date and time." };
  if (p.data.promised.getTime() < Date.now() - 5 * 60000) return { ok: false, error: "The promised time is in the past." };
  return transition(auth.user.id, p.data.orderId, "PAID", "ACCEPTED", p.data.message || undefined, { promisedAt: p.data.promised, acceptedAt: new Date() });
}

export async function advanceOrder(orderId: string, expected: OrderStatus, message: string, courierName?: string, courierTrackingNo?: string): Promise<ActionResult> {
  const auth = await staffForAction();
  if (!auth.ok) return auth;
  const p = z
    .object({ orderId: id, message: z.string().trim().max(300), courierName: z.string().trim().max(60).optional(), courierTrackingNo: z.string().trim().max(60).optional() })
    .safeParse({ orderId, message, courierName, courierTrackingNo });
  if (!p.success) return { ok: false, error: "Invalid input." };
  const order = await db.order.findUnique({ where: { id: p.data.orderId } });
  if (!order) return { ok: false, error: "Order not found." };
  const to = nextStatus(expected, order.fulfillment);
  if (!to || to === "ACCEPTED") return { ok: false, error: "Use Accept to accept a new order." };
  const extra: Record<string, unknown> = {};
  if (to === "OUT_FOR_DELIVERY") Object.assign(extra, { courierName: p.data.courierName || null, courierTrackingNo: p.data.courierTrackingNo || null });
  if (to === "COMPLETED") extra.completedAt = new Date();
  return transition(auth.user.id, order.id, expected, to, p.data.message || undefined, extra);
}

async function transition(staffId: string, orderId: string, from: OrderStatus, to: OrderStatus, message: string | undefined, data: Record<string, unknown>): Promise<ActionResult> {
  const r = await db.$transaction(async (tx) => {
    // Optimistic check: only moves if nobody else moved it first (no double-advance from two phones).
    const n = await tx.order.updateMany({ where: { id: orderId, status: from }, data: { status: to, ...data } });
    if (!n.count) return null;
    const o = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    const defaultMsg: Partial<Record<OrderStatus, string>> = {
      ACCEPTED: `Ammima's kitchen accepted your order. ${o.fulfillment === "PICKUP" ? "Ready to collect" : "Expected by"} ${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(o.promisedAt!)}.`,
      PACKING: "Your order is being prepared and packed.",
      READY_FOR_PICKUP: "Your order is ready for pickup.",
      OUT_FOR_DELIVERY: `Your order is out for delivery${o.courierName ? ` with ${o.courierName}` : ""}${o.courierTrackingNo ? ` (tracking ${o.courierTrackingNo})` : ""}.`,
      COMPLETED: o.fulfillment === "PICKUP" ? "Collected. Thank you for ordering from Ammima's Masala!" : "Delivered. Thank you for ordering from Ammima's Masala!",
    };
    const ev = await tx.orderEvent.create({ data: { orderId, type: `STATUS:${to}`, status: to, message: message || defaultMsg[to] || statusLabel(to, o.fulfillment), source: "STAFF", staffId } });
    if (NOTIFY.includes(to)) await enqueue(tx, orderId, "STATUS_UPDATE", ev.id);
    return ev;
  });
  if (!r) return { ok: false, error: "This order was already updated by someone else. Refresh to see the latest." };
  await audit(staffId, `ORDER_${to}`, "Order", orderId);
  void processOutbox(5, orderId).catch(() => undefined);
  revalidatePath("/staff");
  revalidatePath(`/staff/orders/${orderId}`);
  return { ok: true };
}

export async function updateEta(orderId: string, promised: string, message: string): Promise<ActionResult> {
  const auth = await staffForAction();
  if (!auth.ok) return auth;
  const p = z.object({ orderId: id, promised: istLocal, message: z.string().trim().max(300) }).safeParse({ orderId, promised, message });
  if (!p.success) return { ok: false, error: "Enter a valid date and time." };
  const o = await db.order.findUnique({ where: { id: p.data.orderId } });
  if (!o || !["ACCEPTED", "PACKING", "OUT_FOR_DELIVERY", "READY_FOR_PICKUP"].includes(o.status)) return { ok: false, error: "ETA can only be changed on accepted orders." };
  await db.$transaction(async (tx) => {
    await tx.order.update({ where: { id: o.id }, data: { promisedAt: p.data.promised } });
    const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(p.data.promised);
    const ev = await tx.orderEvent.create({ data: { orderId: o.id, type: "ETA_UPDATED", message: p.data.message || `Updated estimate: ${when}.`, source: "STAFF", staffId: auth.user.id } });
    await enqueue(tx, o.id, "STATUS_UPDATE", ev.id);
  });
  await audit(auth.user.id, "ORDER_ETA", "Order", o.id, { promisedAt: p.data.promised });
  void processOutbox(5, o.id).catch(() => undefined);
  revalidatePath(`/staff/orders/${o.id}`);
  return { ok: true };
}

export async function addCustomerNote(orderId: string, message: string): Promise<ActionResult> {
  const auth = await staffForAction();
  if (!auth.ok) return auth;
  const p = z.object({ orderId: id, message: z.string().trim().min(3).max(300) }).safeParse({ orderId, message });
  if (!p.success) return { ok: false, error: "Write a short message (3–300 characters)." };
  await db.$transaction(async (tx) => {
    const ev = await tx.orderEvent.create({ data: { orderId: p.data.orderId, type: "NOTE", message: p.data.message, source: "STAFF", staffId: auth.user.id } });
    await enqueue(tx, p.data.orderId, "STATUS_UPDATE", ev.id);
  });
  await audit(auth.user.id, "ORDER_NOTE", "Order", p.data.orderId);
  revalidatePath(`/staff/orders/${p.data.orderId}`);
  return { ok: true };
}

export async function markContactHandled(contactId: string): Promise<ActionResult> {
  const auth = await staffForAction();
  if (!auth.ok) return auth;
  const c = await db.contactRequest.update({ where: { id: z.string().max(40).parse(contactId) }, data: { handledAt: new Date() } });
  await audit(auth.user.id, "CONTACT_HANDLED", "ContactRequest", c.id);
  revalidatePath(`/staff/orders/${c.orderId}`);
  return { ok: true };
}

/** OWNER: cancel a paid order and refund it in full. */
export async function cancelAndRefund(orderId: string, reason: string): Promise<ActionResult> {
  const auth = await staffForAction("OWNER");
  if (!auth.ok) return auth;
  const p = z.object({ orderId: id, reason: z.string().trim().min(3).max(300) }).safeParse({ orderId, reason });
  if (!p.success) return { ok: false, error: "Give a short reason for the customer." };
  const done = await db.$transaction(async (tx) => {
    const n = await tx.order.updateMany({ where: { id: p.data.orderId, status: { in: ["PAID", "ACCEPTED", "PACKING", "READY_FOR_PICKUP"] } }, data: { status: "CANCELLED" } });
    if (!n.count) return false;
    const ev = await tx.orderEvent.create({ data: { orderId: p.data.orderId, type: "CANCELLED", status: "CANCELLED", message: `Order cancelled: ${p.data.reason} A full refund is on its way.`, source: "STAFF", staffId: auth.user.id } });
    await enqueue(tx, p.data.orderId, "STATUS_UPDATE", ev.id);
    // Return reserved stock.
    const items = await tx.orderItem.findMany({ where: { orderId: p.data.orderId }, include: { variant: { select: { stockQty: true } } } });
    for (const i of items) if (i.variant.stockQty !== null) await tx.$executeRaw`UPDATE "ProductVariant" SET "stockQty" = "stockQty" + ${i.quantity} WHERE id = ${i.variantId}`;
    return true;
  });
  if (!done) return { ok: false, error: "This order can't be cancelled in its current state." };
  await audit(auth.user.id, "ORDER_CANCEL_REFUND", "Order", p.data.orderId, { reason: p.data.reason });
  const refunded = await refundOrder(p.data.orderId);
  void processOutbox(5, p.data.orderId).catch(() => undefined);
  revalidatePath(`/staff/orders/${p.data.orderId}`);
  return { ok: true, message: refunded ? "Cancelled and refunded." : "Cancelled. Refund failed — an alert was raised; refund from the Razorpay dashboard." };
}

/** Staff: mark a pack size sold out / back in stock, and set stock. */
export async function setVariantAvailability(variantId: string, soldOut: boolean, stockQty: string): Promise<ActionResult> {
  const auth = await staffForAction();
  if (!auth.ok) return auth;
  const p = z.object({ variantId: id, soldOut: z.boolean(), stockQty: z.union([z.literal(""), z.coerce.number().int().min(0).max(100000)]) }).safeParse({ variantId, soldOut, stockQty });
  if (!p.success) return { ok: false, error: "Stock must be a whole number (or blank for not tracked)." };
  const v = await db.productVariant.update({ where: { id: p.data.variantId }, data: { soldOut: p.data.soldOut, stockQty: p.data.stockQty === "" ? null : p.data.stockQty }, include: { product: true } });
  await audit(auth.user.id, "VARIANT_AVAILABILITY", "ProductVariant", v.id, { soldOut: v.soldOut, stockQty: v.stockQty });
  revalidatePath("/staff/products");
  revalidatePath(`/products/${v.product.slug}`);
  revalidatePath("/shop", "layout");
  return { ok: true };
}

/** OWNER: change a price. */
export async function setVariantPrice(variantId: string, rupees: string): Promise<ActionResult> {
  const auth = await staffForAction("OWNER");
  if (!auth.ok) return auth;
  const p = z.object({ variantId: id, rupees: z.coerce.number().min(1).max(100000) }).safeParse({ variantId, rupees });
  if (!p.success) return { ok: false, error: "Enter a price in rupees." };
  const v = await db.productVariant.update({ where: { id: p.data.variantId }, data: { pricePaise: Math.round(p.data.rupees * 100) }, include: { product: true } });
  await audit(auth.user.id, "VARIANT_PRICE", "ProductVariant", v.id, { pricePaise: v.pricePaise });
  revalidatePath("/staff/products");
  revalidatePath(`/products/${v.product.slug}`);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** OWNER: store settings. */
export async function saveStoreSettings(input: { orderingPaused: boolean; pauseMessage: string; pickupEnabled: boolean; deliveryEnabled: boolean; pickupAddress: string; contactPhone: string; contactEmail: string; hours: Record<string, string> }): Promise<ActionResult> {
  const auth = await staffForAction("OWNER");
  if (!auth.ok) return auth;
  const range = /^(\d{2}:\d{2})-(\d{2}:\d{2})$/;
  const p = z
    .object({
      orderingPaused: z.boolean(), pauseMessage: z.string().trim().max(200), pickupEnabled: z.boolean(), deliveryEnabled: z.boolean(),
      pickupAddress: z.string().trim().min(5).max(200), contactPhone: z.string().trim().min(8).max(20), contactEmail: z.string().trim().email().max(120),
      hours: z.record(z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]), z.string().trim().refine((s) => s === "" || s.split(",").every((r) => range.test(r.trim())), "Use HH:MM-HH:MM")),
    })
    .safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const weeklyHours = Object.fromEntries(Object.entries(p.data.hours).map(([d, s]) => [d, s ? s.split(",").map((r) => r.trim().split("-")) : []]));
  await db.storeSettings.update({ where: { id: 1 }, data: { orderingPaused: p.data.orderingPaused, pauseMessage: p.data.pauseMessage || null, pickupEnabled: p.data.pickupEnabled, deliveryEnabled: p.data.deliveryEnabled, pickupAddress: p.data.pickupAddress, contactPhone: p.data.contactPhone, contactEmail: p.data.contactEmail, weeklyHours } });
  await audit(auth.user.id, "SETTINGS", "StoreSettings", "1", { ...p.data });
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}

/** Staff may pause ordering quickly (e.g. kitchen overwhelmed); OWNER controls everything else. */
export async function togglePause(paused: boolean): Promise<ActionResult> {
  const auth = await staffForAction();
  if (!auth.ok) return auth;
  await db.storeSettings.update({ where: { id: 1 }, data: { orderingPaused: paused } });
  await audit(auth.user.id, paused ? "ORDERING_PAUSED" : "ORDERING_RESUMED", "StoreSettings", "1");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function addClosure(date: string, reason: string): Promise<ActionResult> {
  const auth = await staffForAction("OWNER");
  if (!auth.ok) return auth;
  const p = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), reason: z.string().trim().min(2).max(80) }).safeParse({ date, reason });
  if (!p.success) return { ok: false, error: "Pick a date and give a reason." };
  await db.closure.upsert({ where: { date: new Date(p.data.date) }, update: { reason: p.data.reason }, create: { date: new Date(p.data.date), reason: p.data.reason } });
  await audit(auth.user.id, "CLOSURE_ADD", "Closure", p.data.date, { reason: p.data.reason });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removeClosure(closureId: string): Promise<ActionResult> {
  const auth = await staffForAction("OWNER");
  if (!auth.ok) return auth;
  await db.closure.delete({ where: { id: z.string().max(40).parse(closureId) } });
  await audit(auth.user.id, "CLOSURE_REMOVE", "Closure", closureId);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** OWNER: approve sample content (prices, hours, allergens, policies, delivery rules) for launch. */
export async function approveContent(confirm: string): Promise<ActionResult> {
  const auth = await staffForAction("OWNER");
  if (!auth.ok) return auth;
  if (confirm !== "APPROVE") return { ok: false, error: 'Type APPROVE to confirm.' };
  await db.storeSettings.update({ where: { id: 1 }, data: { contentApprovedAt: new Date(), contentApprovedBy: auth.user.email } });
  await audit(auth.user.id, "CONTENT_APPROVED", "StoreSettings", "1");
  revalidatePath("/", "layout");
  return { ok: true, message: "Content approved." };
}

/** OWNER: add a staff member (STAFF role; owners are created from the command line). */
export async function addStaff(email: string, name: string, password: string): Promise<ActionResult> {
  const auth = await staffForAction("OWNER");
  if (!auth.ok) return auth;
  const p = z.object({ email: z.string().trim().toLowerCase().email().max(120), name: z.string().trim().min(2).max(60), password: z.string() }).safeParse({ email, name, password });
  if (!p.success) return { ok: false, error: "Enter a name and valid email." };
  const weak = passwordProblems(p.data.password);
  if (weak) return { ok: false, error: weak };
  if (await db.staffUser.findUnique({ where: { email: p.data.email } })) return { ok: false, error: "That email already has an account." };
  const u = await db.staffUser.create({ data: { email: p.data.email, name: p.data.name, role: "STAFF", passwordHash: await hashPassword(p.data.password) } });
  await audit(auth.user.id, "STAFF_ADD", "StaffUser", u.id);
  revalidatePath("/staff/settings");
  return { ok: true, message: `Added ${u.name}. They'll set up two-step verification at first sign-in.` };
}

export async function setStaffActive(userId: string, active: boolean): Promise<ActionResult> {
  const auth = await staffForAction("OWNER");
  if (!auth.ok) return auth;
  if (userId === auth.user.id) return { ok: false, error: "You can't deactivate yourself." };
  await db.staffUser.update({ where: { id: z.string().max(40).parse(userId) }, data: { active } });
  if (!active) await db.staffSession.deleteMany({ where: { userId } });
  await audit(auth.user.id, active ? "STAFF_ACTIVATE" : "STAFF_DEACTIVATE", "StaffUser", userId);
  revalidatePath("/staff/settings");
  return { ok: true };
}

/** Owner resets a team member who lost their phone or password: temporary password, MFA re-enrolment,
 *  all their sessions signed out. */
export async function resetStaffAccess(userId: string, tempPassword: string): Promise<ActionResult> {
  const auth = await staffForAction("OWNER");
  if (!auth.ok) return auth;
  const id = z.string().max(40).parse(userId);
  if (id === auth.user.id) return { ok: false, error: "You can't reset your own account here." };
  const weak = passwordProblems(tempPassword);
  if (weak) return { ok: false, error: weak };
  const u = await db.staffUser.findUnique({ where: { id } });
  if (!u) return { ok: false, error: "Account not found." };
  await db.$transaction([
    db.staffUser.update({ where: { id }, data: { passwordHash: await hashPassword(tempPassword), totpEnabled: false, totpSecretEnc: null, totpLastStep: null, failedLogins: 0, lockedUntil: null } }),
    db.staffSession.deleteMany({ where: { userId: id } }),
  ]);
  await audit(auth.user.id, "STAFF_RESET", "StaffUser", id);
  revalidatePath("/staff/settings");
  return { ok: true, message: `Reset ${u.name}. Give them the temporary password; they'll set up two-step verification again at sign-in.` };
}

export async function resolveAlert(alertId: string): Promise<ActionResult> {
  const auth = await staffForAction();
  if (!auth.ok) return auth;
  await db.alert.update({ where: { id: z.string().max(40).parse(alertId) }, data: { resolvedAt: new Date() } });
  await audit(auth.user.id, "ALERT_RESOLVE", "Alert", alertId);
  revalidatePath("/staff/alerts");
  return { ok: true };
}

/** Any signed-in staff member with MFA: mark a public enquiry (gift, corporate, wholesale, restock) as handled. */
export async function markEnquiryHandled(enquiryId: string): Promise<ActionResult> {
  const auth = await staffForAction();
  if (!auth.ok) return auth;
  const parsed = id.safeParse(enquiryId);
  if (!parsed.success) return { ok: false, error: "Unknown enquiry" };
  const r = await db.enquiry.updateMany({ where: { id: parsed.data, handledAt: null }, data: { handledAt: new Date() } });
  if (r.count) await audit(auth.user.id, "ENQUIRY_HANDLED", "Enquiry", parsed.data);
  revalidatePath("/staff/enquiries");
  return { ok: true };
}
