import "server-only";
import { hmacHex, safeEqual } from "./crypto";
import { env } from "./env";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

/**
 * Private tracking tokens: "<orderRef>.<mac>" where mac = HMAC-SHA256(secret, orderId:nonce) truncated to 128 bits.
 * Unguessable, never stored in plaintext, and revocable by rotating the order's nonce.
 */
export function makeTrackingToken(order: { id: string; ref: string; trackingNonce: string }) {
  const mac = hmacHex(env.trackingSecret(), `${order.id}:${order.trackingNonce}`).slice(0, 32);
  return `${order.ref}.${mac}`;
}
export function parseTrackingToken(token: string): { ref: string; mac: string } | null {
  const m = /^(AM-[A-Z0-9]{6,10})\.([a-f0-9]{32})$/.exec(token);
  return m ? { ref: m[1], mac: m[2] } : null;
}
export function verifyTrackingToken(order: { id: string; ref: string; trackingNonce: string }, token: string) {
  return safeEqual(makeTrackingToken(order), token);
}
/**
 * The token is placed in the URL fragment, which browsers never send to servers — so it cannot appear in
 * access logs, analytics, CDN logs or Referer headers. The tracking page reads it client-side and POSTs it.
 */
export const trackingUrl = (token: string) => `${env.appUrl()}/track#${token}`;

/** Resolve a token to its order, or null. Constant work regardless of which part fails. */
export async function orderFromToken(token: unknown) {
  if (typeof token !== "string") return null;
  const parsed = parseTrackingToken(token);
  if (!parsed) return null;
  const order = await db.query.orders.findFirst({ where: eq(schema.orders.ref, parsed.ref) });
  if (!order || !verifyTrackingToken(order, token)) return null;
  return order;
}
