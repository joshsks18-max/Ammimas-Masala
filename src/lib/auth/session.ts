// Staff sessions: random 256-bit token in an HttpOnly, Secure, SameSite=Strict cookie;
// only its SHA-256 hash is stored. 12h absolute lifetime, 2h idle timeout.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { StaffRole, StaffUser } from "@prisma/client";
import { db } from "../db";
import { env } from "../env";
import { randomToken, sha256 } from "../tokens";

export const COOKIE = env().APP_URL.startsWith("https://") ? "__Host-am_staff" : "am_staff";
const ABSOLUTE_MS = 12 * 3600_000;
const IDLE_MS = 2 * 3600_000;

export async function createSession(userId: string, mfaVerified: boolean) {
  const token = randomToken();
  await db.staffSession.create({ data: { tokenHash: sha256(token), userId, mfaVerified, expiresAt: new Date(Date.now() + ABSOLUTE_MS) } });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: env().APP_URL.startsWith("https://"),
    sameSite: "strict",
    path: "/",
    maxAge: ABSOLUTE_MS / 1000,
  });
}

export async function readSession() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const s = await db.staffSession.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
  if (!s) return null;
  const now = Date.now();
  if (s.expiresAt.getTime() < now || s.lastSeenAt.getTime() < now - IDLE_MS || !s.user.active) {
    await db.staffSession.delete({ where: { id: s.id } }).catch(() => undefined);
    return null;
  }
  if (now - s.lastSeenAt.getTime() > 60_000) await db.staffSession.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } });
  return s;
}

/** Upgrade a password-only session after a correct TOTP: rotate the token (prevents fixation). */
export async function upgradeSessionAfterMfa(sessionId: string, userId: string) {
  await db.staffSession.delete({ where: { id: sessionId } });
  await createSession(userId, true);
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.staffSession.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.delete(COOKIE);
}

export class ForbiddenError extends Error {}

/**
 * Server-side authorization for every staff page and action.
 * Requires a live session with completed MFA, and (optionally) a specific role.
 */
export async function requireStaff(role?: StaffRole): Promise<StaffUser> {
  const s = await readSession();
  if (!s) redirect("/staff/login");
  if (!s.mfaVerified) redirect(s.user.totpEnabled ? "/staff/mfa" : "/staff/mfa/setup");
  if (role === "OWNER" && s.user.role !== "OWNER") throw new ForbiddenError("Owner only");
  return s.user;
}

/** Same check for actions, returning a result instead of redirecting. */
export async function staffForAction(role?: StaffRole): Promise<{ ok: true; user: StaffUser } | { ok: false; error: string }> {
  const s = await readSession();
  if (!s || !s.mfaVerified) return { ok: false, error: "Your session has ended. Please sign in again." };
  if (role === "OWNER" && s.user.role !== "OWNER") return { ok: false, error: "Only the owner can do this." };
  return { ok: true, user: s.user };
}
