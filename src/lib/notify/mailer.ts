import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { env } from "../env";

export interface Mail { to: string; subject: string; text: string; html: string }

let failuresLeft = Number(process.env.MAIL_SIMULATE_FAILURES || 0);
let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

export async function sendMail(m: Mail): Promise<void> {
  const e = env();
  if (failuresLeft > 0 && e.APP_ENV !== "production") {
    failuresLeft--;
    throw new Error("Simulated mail outage");
  }
  if (e.EMAIL_TRANSPORT === "smtp") {
    transporter ??= nodemailer.createTransport(e.SMTP_URL);
    await transporter.sendMail({ from: e.EMAIL_FROM, ...m });
    return;
  }
  // "file" transport: development/staging mailbox written to disk (never to logs).
  await mkdir(e.MAIL_DIR, { recursive: true });
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
  await writeFile(path.join(e.MAIL_DIR, name), JSON.stringify({ from: e.EMAIL_FROM, ...m, sentAt: new Date().toISOString() }, null, 2));
}
