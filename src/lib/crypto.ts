import { createCipheriv, createDecipheriv, randomBytes, createHash } from "node:crypto";
import { env } from "./env";

function key(): Buffer {
  const raw = env().DATA_ENCRYPTION_KEY;
  const k = Buffer.from(raw, "base64");
  if (k.length === 32) return k;
  if (env().APP_ENV === "production") throw new Error("DATA_ENCRYPTION_KEY missing");
  // Development fallback only — production refuses to start without a real key (see env.ts).
  return createHash("sha256").update("ammima-dev-only-key").digest();
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString("base64url")).join(".");
}

export function decrypt(blob: string): string {
  const [iv, tag, ct] = blob.split(".").map((p) => Buffer.from(p, "base64url"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString("utf8");
}
