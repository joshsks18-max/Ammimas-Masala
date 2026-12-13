import { hash, verify } from "@node-rs/argon2";

// OWASP ASVS 2.4: argon2id with memory-hard parameters.
const OPTS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;
export const hashPassword = (pw: string) => hash(pw, OPTS);
export const verifyPassword = (h: string, pw: string) => verify(h, pw).catch(() => false);

export function passwordProblems(pw: string): string | null {
  if (pw.length < 12) return "Use at least 12 characters.";
  if (pw.length > 128) return "Use at most 128 characters.";
  if (/^(.)\1+$/.test(pw) || /password|ammima|123456|qwerty/i.test(pw)) return "That password is too easy to guess.";
  return null;
}
