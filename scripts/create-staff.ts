// Create (or reset) a staff account from the command line. Used to create the first OWNER in production.
//   npm run staff:create -- --email owner@example.com --name "Ammima" --role OWNER
//   npm run staff:create -- --email owner@example.com --reset   (new password + MFA re-enrolment, signs out everywhere)
// The password is typed at a hidden prompt (or piped on stdin), never passed as an argument, so it stays
// out of shell history and process listings.
import { parseArgs } from "node:util";
import { PrismaClient } from "@prisma/client";
import { hashPassword, passwordProblems } from "../src/lib/auth/password";

async function readPassword(prompt: string): Promise<string> {
  const stdin = process.stdin;
  if (!stdin.isTTY) {
    let data = "";
    for await (const chunk of stdin) data += chunk;
    return data.split(/\r?\n/)[0] ?? "";
  }
  process.stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");
  return new Promise((resolve) => {
    let pw = "";
    const onData = (ch: string) => {
      for (const c of ch) {
        if (c === "\r" || c === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          return resolve(pw);
        }
        if (c === "\u0003") process.exit(130);
        if (c === "\u007f") pw = pw.slice(0, -1);
        else pw += c;
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  const { values } = parseArgs({
    options: { email: { type: "string" }, name: { type: "string" }, role: { type: "string", default: "STAFF" }, reset: { type: "boolean", default: false } },
  });
  const email = values.email?.trim().toLowerCase();
  const role = values.role?.toUpperCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Pass --email with a valid address.");
  if (role !== "OWNER" && role !== "STAFF") throw new Error("--role must be OWNER or STAFF.");

  const db = new PrismaClient();
  try {
    const existing = await db.staffUser.findUnique({ where: { email } });
    if (existing && !values.reset) throw new Error("That email already has an account. Use --reset to set a new password.");
    if (!existing && values.reset) throw new Error("No account with that email.");
    if (!existing && (!values.name || values.name.trim().length < 2)) throw new Error("Pass --name for a new account.");

    const pw = await readPassword("New password (12+ characters): ");
    const weak = passwordProblems(pw);
    if (weak) throw new Error(weak);
    if (process.stdin.isTTY && (await readPassword("Repeat password: ")) !== pw) throw new Error("Passwords didn't match.");

    const passwordHash = await hashPassword(pw);
    if (existing) {
      await db.$transaction([
        db.staffUser.update({ where: { id: existing.id }, data: { passwordHash, totpEnabled: false, totpSecretEnc: null, totpLastStep: null, failedLogins: 0, lockedUntil: null, active: true } }),
        db.staffSession.deleteMany({ where: { userId: existing.id } }),
        db.auditLog.create({ data: { action: "STAFF_RESET_CLI", targetType: "StaffUser", targetId: existing.id } }),
      ]);
      console.log(`Reset ${email}. They'll set up two-step verification again at next sign-in.`);
    } else {
      const u = await db.staffUser.create({ data: { email, name: values.name!.trim(), role, passwordHash } });
      await db.auditLog.create({ data: { action: "STAFF_CREATE_CLI", targetType: "StaffUser", targetId: u.id } });
      console.log(`Created ${role} ${email}. Sign in at /staff/login and scan the QR code to turn on two-step verification.`);
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
