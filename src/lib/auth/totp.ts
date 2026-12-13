import { Secret, TOTP } from "otpauth";

export function newTotpSecret(): string {
  return new Secret({ size: 20 }).base32;
}

function totp(secretB32: string, label: string) {
  return new TOTP({ issuer: "Ammima's Masala", label, algorithm: "SHA1", digits: 6, period: 30, secret: Secret.fromBase32(secretB32) });
}

export const totpUri = (secretB32: string, label: string) => totp(secretB32, label).toString();

/** Accepts the current code and one step either side for clock drift. Returns the matched time-step. */
export function verifyTotp(secretB32: string, code: string, lastStep: number | null = null): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const delta = totp(secretB32, "x").validate({ token: code, window: 1 });
  if (delta === null) return null;
  const step = Math.floor(Date.now() / 30000) + delta;
  if (lastStep !== null && step <= lastStep) return null; // replayed code
  return step;
}

export function currentTotp(secretB32: string): string {
  return totp(secretB32, "x").generate();
}
