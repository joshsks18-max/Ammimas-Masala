"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import QRCode from "qrcode";
import { db } from "../db";
import { encrypt, decrypt } from "../crypto";
import { clientIp, rateLimit, RateLimitError } from "../ratelimit";
import { hashPassword, verifyPassword } from "./password";
import { newTotpSecret, totpUri, verifyTotp } from "./totp";
import { createSession, destroySession, readSession, upgradeSessionAfterMfa } from "./session";

export type FormState = { error?: string; email?: string } | undefined;
// Used to keep timing similar whether or not the account exists.
let dummyHash: Promise<string> | null = null;
const GENERIC = "Email or password is incorrect.";

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = z.object({ email: z.string().trim().toLowerCase().email().max(120), password: z.string().min(1).max(128) }).safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { error: GENERIC, email: String(fd.get("email") ?? "").slice(0, 120) };
  const { email, password } = parsed.data;
  try {
    const ip = clientIp(await headers());
    await rateLimit("login-ip", ip, 20, 900);
    await rateLimit("login-email", email, 8, 900);
  } catch (e) {
    if (e instanceof RateLimitError) return { error: "Too many sign-in attempts. Please wait 15 minutes.", email };
    throw e;
  }
  const user = await db.staffUser.findUnique({ where: { email } });
  if (!user || !user.active) {
    dummyHash ??= hashPassword("not-a-real-password-timing-equaliser");
    await verifyPassword(await dummyHash, password);
    return { error: GENERIC, email };
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) return { error: "This account is temporarily locked after failed attempts. Try again in 15 minutes.", email };
  if (!(await verifyPassword(user.passwordHash, password))) {
    const failed = user.failedLogins + 1;
    await db.staffUser.update({ where: { id: user.id }, data: { failedLogins: failed, lockedUntil: failed >= 5 ? new Date(Date.now() + 15 * 60000) : null } });
    await db.auditLog.create({ data: { staffId: user.id, action: "LOGIN_FAILED", targetType: "StaffUser", targetId: user.id } });
    return { error: GENERIC, email };
  }
  await db.staffUser.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  await db.staffSession.deleteMany({ where: { userId: user.id, mfaVerified: false } });
  await createSession(user.id, false);
  redirect(user.totpEnabled ? "/staff/mfa" : "/staff/mfa/setup");
}

export async function mfaAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await readSession();
  if (!s) redirect("/staff/login");
  if (!s.user.totpEnabled || !s.user.totpSecretEnc) redirect("/staff/mfa/setup");
  try {
    await rateLimit("mfa", s.user.id, 6, 300);
  } catch {
    return { error: "Too many codes tried. Wait 5 minutes." };
  }
  const step = verifyTotp(decrypt(s.user.totpSecretEnc), String(fd.get("code") ?? "").replace(/\s/g, ""), s.user.totpLastStep);
  if (step === null) {
    await db.auditLog.create({ data: { staffId: s.user.id, action: "MFA_FAILED", targetType: "StaffUser", targetId: s.user.id } });
    return { error: "That code didn't work. Check your authenticator app and try again." };
  }
  await db.staffUser.update({ where: { id: s.user.id }, data: { totpLastStep: step } });
  await db.auditLog.create({ data: { staffId: s.user.id, action: "LOGIN", targetType: "StaffUser", targetId: s.user.id } });
  await upgradeSessionAfterMfa(s.id, s.user.id);
  redirect("/staff");
}

/** Returns the QR code for first-time enrolment (creates the secret on first view). */
export async function enrolmentData() {
  const s = await readSession();
  if (!s) redirect("/staff/login");
  if (s.user.totpEnabled) redirect(s.mfaVerified ? "/staff" : "/staff/mfa");
  let secret = s.user.totpSecretEnc ? decrypt(s.user.totpSecretEnc) : null;
  if (!secret) {
    secret = newTotpSecret();
    await db.staffUser.update({ where: { id: s.user.id }, data: { totpSecretEnc: encrypt(secret) } });
  }
  const uri = totpUri(secret, s.user.email);
  return { secret, qr: await QRCode.toDataURL(uri, { margin: 1, width: 220 }), email: s.user.email };
}

export async function enrolAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await readSession();
  if (!s) redirect("/staff/login");
  if (s.user.totpEnabled || !s.user.totpSecretEnc) redirect("/staff/mfa");
  const step = verifyTotp(decrypt(s.user.totpSecretEnc), String(fd.get("code") ?? "").replace(/\s/g, ""));
  if (step === null) return { error: "That code didn't match. Make sure your phone's time is set automatically, then try again." };
  await db.staffUser.update({ where: { id: s.user.id }, data: { totpEnabled: true, totpLastStep: step } });
  await db.auditLog.create({ data: { staffId: s.user.id, action: "MFA_ENROLLED", targetType: "StaffUser", targetId: s.user.id } });
  await upgradeSessionAfterMfa(s.id, s.user.id);
  redirect("/staff");
}

export async function logoutAction() {
  await destroySession();
  redirect("/staff/login");
}
