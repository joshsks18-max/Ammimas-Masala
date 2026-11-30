#!/usr/bin/env node
/**
 * Lightweight secret scanner for tracked files (complements GitHub secret scanning / gitleaks in CI).
 * Exits 1 if anything that looks like a live credential is committed.
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const RULES = [
  ["Razorpay live key", /rzp_live_[A-Za-z0-9]{10,}/],
  ["Razorpay test key", /rzp_test_[A-Za-z0-9]{10,}/],
  ["Resend API key", /re_[A-Za-z0-9]{20,}/],
  ["AWS access key", /AKIA[0-9A-Z]{16}/],
  ["Private key", /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["GitHub token", /gh[pousr]_[A-Za-z0-9]{30,}/],
  ["Slack webhook", /hooks\.slack\.com\/services\/[A-Z0-9/]+/],
  ["Postgres URL with password", /postgres(ql)?:\/\/[^:\s/]+:(?!postgres@|password@|PASSWORD@|\$\{)[^@\s]{6,}@(?!localhost|127\.0\.0\.1|db:)/],
  ["Generic secret assignment", /(SECRET|PASSWORD|API_KEY|TOKEN)\s*=\s*["']?(?!change-me|dev-|example|your-|<|\$|test|mock)[A-Za-z0-9+/=_-]{24,}/],
];
const files = execSync("git ls-files --cached --others --exclude-standard", { encoding: "utf8" }).split("\n").filter(Boolean)
  .filter((f) => !/\.(png|jpe?g|webp|avif|ico|woff2?|lock)$/.test(f) && !f.includes("package-lock.json") && f !== "scripts/secret-scan.mjs");
let findings = 0;
for (const f of files) {
  let text = ""; try { text = readFileSync(f, "utf8"); } catch { continue; }
  text.split("\n").forEach((line, i) => {
    for (const [name, re] of RULES) if (re.test(line)) { findings++; console.log(`${f}:${i + 1}  ${name}`); }
  });
}
console.log(findings ? `\n${findings} potential secret(s) found` : `scanned ${files.length} files — no secrets found`);
process.exit(findings ? 1 : 0);
