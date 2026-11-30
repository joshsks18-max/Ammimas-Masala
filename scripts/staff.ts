/**
 * Staff account administration from a trusted terminal (e.g. when the owner is locked out).
 *   npm run staff -- list
 *   npm run staff -- create  <email> <name> <OWNER|KITCHEN>      (password read from STAFF_PASSWORD env)
 *   npm run staff -- set-password <email>                         (password read from STAFF_PASSWORD env)
 *   npm run staff -- reset-mfa <email>
 *   npm run staff -- deactivate <email>
 * Passwords are taken from an env var so they don't land in shell history.
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { randomBytes, scrypt as _s } from "node:crypto";
import { promisify } from "node:util";
import { db, pool, schema } from "../src/db";

const scrypt = promisify(_s) as (pw: string, salt: Buffer, len: number, o: object) => Promise<Buffer>;
async function hash(pw: string) {
  if (pw.length < 12) throw new Error("Password must be at least 12 characters");
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `scrypt$32768$${salt.toString("base64")}$${key.toString("base64")}`;
}
const pw = () => { const p = process.env.STAFF_PASSWORD; if (!p) throw new Error("Set STAFF_PASSWORD"); return p; };

async function main() {
  const [cmd, email, name, role] = process.argv.slice(2);
  const byEmail = eq(schema.staffUsers.email, (email ?? "").toLowerCase());
  switch (cmd) {
    case "list": {
      const rows = await db.select({ email: schema.staffUsers.email, role: schema.staffUsers.role, active: schema.staffUsers.active, mfa: schema.staffUsers.mfaEnabled }).from(schema.staffUsers);
      console.table(rows); break;
    }
    case "create":
      if (!["OWNER", "KITCHEN"].includes(role)) throw new Error("role must be OWNER or KITCHEN");
      await db.insert(schema.staffUsers).values({ email: email.toLowerCase(), name, role: role as "OWNER" | "KITCHEN", passwordHash: await hash(pw()) });
      console.log("created"); break;
    case "set-password":
      await db.update(schema.staffUsers).set({ passwordHash: await hash(pw()), failedLogins: 0, lockedUntil: null }).where(byEmail);
      await db.delete(schema.sessions).where(eq(schema.sessions.userId, (await db.query.staffUsers.findFirst({ where: byEmail }))!.id));
      console.log("password updated; sessions revoked"); break;
    case "reset-mfa":
      await db.update(schema.staffUsers).set({ mfaEnabled: false, totpSecretEnc: null, lastTotpStep: null }).where(byEmail);
      console.log("2FA reset; user will enrol at next sign-in"); break;
    case "deactivate":
      await db.update(schema.staffUsers).set({ active: false }).where(byEmail);
      console.log("deactivated"); break;
    default: console.log("usage: list | create <email> <name> <role> | set-password <email> | reset-mfa <email> | deactivate <email>");
  }
}
main().then(() => pool.end()).catch((e) => { console.error(e.message); process.exit(1); });
