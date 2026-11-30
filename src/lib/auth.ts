import "server-only";
import { cookies } from "next/headers";
import { and, eq, gt, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { DUMMY_HASH, decrypt, encrypt, randomToken, sha256, verifyPassword } from "./crypto";
import { env } from "./env";
import { newTotpSecret, otpauthUrl, verifyTotp } from "./totp";

/**
 * Staff authentication: email + password (scrypt) + mandatory TOTP MFA.
 * Sessions are random 256-bit tokens; only their SHA-256 hash is stored. Cookie is HttpOnly, SameSite=Strict,
 * Secure (and __Host- prefixed) in production. 12 h absolute lifetime, 2 h idle timeout.
 */
export const SESSION_COOKIE = env.isProd ? "__Host-am_staff" : "am_staff";
const ABSOLUTE_MS = 12 * 3600_000;
const IDLE_MS = 2 * 3600_000;
const LOCK_AFTER = 5;
const LOCK_MS = 15 * 60_000;

export type Role = "OWNER" | "KITCHEN";
export type StaffSession = {
  sessionId: number; mfaVerified: boolean;
  user: { id: number; name: string; email: string; role: Role; mfaEnabled: boolean };
};

export class AuthError extends Error {
  constructor(public status: 401 | 403, message: string) { super(message); }
}

async function setCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "strict", secure: env.isProd, path: "/", maxAge: ABSOLUTE_MS / 1000,
  });
}

export async function login(emailRaw: string, password: string): Promise<{ ok: true; next: "mfa" | "enroll" } | { ok: false; message: string }> {
  const email = emailRaw.trim().toLowerCase();
  const user = await db.query.staffUsers.findFirst({ where: eq(schema.staffUsers.email, email) });
  const generic = { ok: false as const, message: "Incorrect email or password." };
  if (!user || !user.active) { await verifyPassword(password, DUMMY_HASH); return generic; }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return { ok: false, message: "Too many attempts. This account is locked for 15 minutes." };
  }
  if (!(await verifyPassword(password, user.passwordHash))) {
    const failed = user.failedLogins + 1;
    await db.update(schema.staffUsers).set({ failedLogins: failed >= LOCK_AFTER ? 0 : failed, lockedUntil: failed >= LOCK_AFTER ? new Date(Date.now() + LOCK_MS) : null })
      .where(eq(schema.staffUsers.id, user.id));
    return generic;
  }
  await db.update(schema.staffUsers).set({ failedLogins: 0, lockedUntil: null }).where(eq(schema.staffUsers.id, user.id));
  // Session fixation defence: always mint a fresh token at login.
  const token = randomToken(32);
  await db.insert(schema.sessions).values({ tokenHash: sha256(token), userId: user.id, mfaVerified: false, expiresAt: new Date(Date.now() + ABSOLUTE_MS) });
  await setCookie(token);
  await db.insert(schema.auditLog).values({ userId: user.id, action: "auth.password_ok" });
  return { ok: true, next: user.mfaEnabled ? "mfa" : "enroll" };
}

export async function getSession(): Promise<StaffSession | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const now = new Date();
  const rows = await db.select({ s: schema.sessions, u: schema.staffUsers }).from(schema.sessions)
    .innerJoin(schema.staffUsers, eq(schema.staffUsers.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.tokenHash, sha256(token)), gt(schema.sessions.expiresAt, now), gt(schema.sessions.lastSeenAt, new Date(now.getTime() - IDLE_MS))))
    .limit(1);
  const row = rows[0];
  if (!row || !row.u.active) return null;
  if (now.getTime() - row.s.lastSeenAt.getTime() > 60_000) {
    await db.update(schema.sessions).set({ lastSeenAt: now }).where(eq(schema.sessions.id, row.s.id));
  }
  return {
    sessionId: row.s.id, mfaVerified: row.s.mfaVerified,
    user: { id: row.u.id, name: row.u.name, email: row.u.email, role: row.u.role, mfaEnabled: row.u.mfaEnabled },
  };
}

/** Server-side authorization gate for every staff page and API. */
export async function requireStaff(roles: Role[] = ["OWNER", "KITCHEN"], opts: { allowPendingMfa?: boolean } = {}): Promise<StaffSession> {
  const s = await getSession();
  if (!s) throw new AuthError(401, "Please sign in.");
  if (!s.mfaVerified && !opts.allowPendingMfa) throw new AuthError(401, "Two-factor verification required.");
  if (!roles.includes(s.user.role)) throw new AuthError(403, "You don't have permission to do that.");
  return s;
}

export async function verifyMfa(code: string): Promise<{ ok: boolean; message?: string }> {
  const s = await getSession();
  if (!s) return { ok: false, message: "Session expired. Please sign in again." };
  const u = await db.query.staffUsers.findFirst({ where: eq(schema.staffUsers.id, s.user.id) });
  if (!u?.mfaEnabled || !u.totpSecretEnc) return { ok: false, message: "Two-factor is not set up." };
  const step = verifyTotp(decrypt(u.totpSecretEnc), code.trim());
  if (step === null || (u.lastTotpStep !== null && step <= u.lastTotpStep)) return { ok: false, message: "That code isn't valid. Try the newest code." };
  await rotateVerified(s, u.id, step);
  return { ok: true };
}

/** After MFA succeeds, replace the session token (privilege change) and mark it verified. */
async function rotateVerified(s: StaffSession, userId: number, step: number) {
  const token = randomToken(32);
  await db.transaction(async (tx) => {
    await tx.update(schema.staffUsers).set({ lastTotpStep: step }).where(eq(schema.staffUsers.id, userId));
    await tx.update(schema.sessions).set({ tokenHash: sha256(token), mfaVerified: true, lastSeenAt: new Date() }).where(eq(schema.sessions.id, s.sessionId));
    await tx.insert(schema.auditLog).values({ userId, action: "auth.mfa_ok" });
  });
  await setCookie(token);
}

export async function beginEnrollment(): Promise<{ ok: true; secret: string; url: string } | { ok: false; message: string }> {
  const s = await getSession();
  if (!s) return { ok: false, message: "Session expired." };
  if (s.user.mfaEnabled) return { ok: false, message: "Two-factor is already set up. Ask the owner to reset it." };
  const secret = newTotpSecret();
  await db.update(schema.staffUsers).set({ totpSecretEnc: encrypt(secret) }).where(eq(schema.staffUsers.id, s.user.id));
  return { ok: true, secret, url: otpauthUrl(secret, s.user.email) };
}

export async function confirmEnrollment(code: string): Promise<{ ok: boolean; message?: string }> {
  const s = await getSession();
  if (!s || s.user.mfaEnabled) return { ok: false, message: "Session expired." };
  const u = await db.query.staffUsers.findFirst({ where: eq(schema.staffUsers.id, s.user.id) });
  if (!u?.totpSecretEnc) return { ok: false, message: "Start setup again." };
  const step = verifyTotp(decrypt(u.totpSecretEnc), code.trim());
  if (step === null) return { ok: false, message: "That code isn't valid. Check your phone's clock and try again." };
  await db.update(schema.staffUsers).set({ mfaEnabled: true }).where(eq(schema.staffUsers.id, u.id));
  await rotateVerified(s, u.id, step);
  return { ok: true };
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, sha256(token)));
  jar.delete(SESSION_COOKIE);
}

export async function purgeExpiredSessions() {
  await db.delete(schema.sessions).where(lt(schema.sessions.expiresAt, new Date()));
}
