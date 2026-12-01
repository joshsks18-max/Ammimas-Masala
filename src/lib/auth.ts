import "server-only";
import { createHmac, randomBytes, scrypt as _scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { q } from "./db";

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const COOKIE = "am_admin";
const MAX_AGE = 60 * 60 * 12; // 12 hours

export type Role = "owner" | "staff";
export type AdminSession = { id: number; email: string; name: string; role: Role };

declare global {
  // eslint-disable-next-line no-var
  var __ammimaDevSecret: string | undefined;
}

function secret() {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET (32+ characters) must be set in production.");
  }
  globalThis.__ammimaDevSecret ??= randomBytes(32).toString("hex");
  return globalThis.__ammimaDevSecret;
}

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return ["scrypt", salt.toString("hex"), key.toString("hex")].join(":");
}

export async function verifyPassword(pw: string, stored: string) {
  const [, saltHex, keyHex] = stored.split(":");
  if (!saltHex || !keyHex) return false;
  const key = await scrypt(pw, Buffer.from(saltHex, "hex"), 64);
  const expected = Buffer.from(keyHex, "hex");
  return expected.length === key.length && timingSafeEqual(expected, key);
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export async function ensureBootstrapOwner() {
  const [{ n }] = await q<{ n: number }>("SELECT count(*)::int AS n FROM admin_users");
  if (n > 0) return;
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const pw = process.env.ADMIN_PASSWORD;
  if (!email || !pw || pw.length < 10) return;
  await q(
    "INSERT INTO admin_users (email, name, password_hash, role) VALUES ($1,$2,$3,'owner') ON CONFLICT DO NOTHING",
    [email, "Owner", await hashPassword(pw)],
  );
}

export async function login(email: string, password: string): Promise<boolean> {
  await ensureBootstrapOwner();
  const [u] = await q<{ id: number; password_hash: string }>(
    "SELECT id, password_hash FROM admin_users WHERE email = $1",
    [email.trim().toLowerCase()],
  );
  if (!u || !(await verifyPassword(password, u.password_hash))) return false;
  const payload = Buffer.from(JSON.stringify({ id: u.id, exp: Date.now() + MAX_AGE * 1000 })).toString("base64url");
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
  return true;
}

export async function logout() {
  (await cookies()).delete(COOKIE);
}

export async function getAdmin(): Promise<AdminSession | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (expected.length !== sig.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null;
  const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as { id: number; exp: number };
  if (data.exp < Date.now()) return null;
  const [u] = await q<AdminSession>("SELECT id, email, name, role FROM admin_users WHERE id = $1", [data.id]);
  return u ?? null;
}

/** Call at the top of every admin page and server action. */
export async function requireAdmin(role?: Role): Promise<AdminSession> {
  const s = await getAdmin();
  if (!s) redirect("/admin/login");
  if (role === "owner" && s.role !== "owner") throw new Error("Only the owner can do this.");
  return s;
}
