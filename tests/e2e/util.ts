import { expect, type Page, type BrowserContext } from "@playwright/test";
import { Client } from "pg";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { E2E_DB, STAFF } from "./env";
import { totpAt, currentStep } from "../../src/lib/totp";

export async function sql<T = Record<string, unknown>>(q: string, params: unknown[] = []): Promise<T[]> {
  const c = new Client({ connectionString: E2E_DB });
  await c.connect();
  try { return (await c.query(q, params)).rows as T[]; } finally { await c.end(); }
}

export async function waitFor<T>(fn: () => Promise<T>, ok: (v: T) => boolean, ms = 30_000): Promise<T> {
  const end = Date.now() + ms; let v = await fn();
  while (!ok(v) && Date.now() < end) { await new Promise((r) => setTimeout(r, 500)); v = await fn(); }
  return v;
}

/** Fresh TOTP code for a staff member, waiting for a new 30 s step if the current one was already used. */
export async function totpFor(role: keyof typeof STAFF) {
  const secret = readFileSync(STAFF[role].secretFile, "utf8").trim();
  const [u] = await sql<{ last_totp_step: number | null }>("select last_totp_step from staff_users where email = $1", [STAFF[role].email]);
  while (u.last_totp_step !== null && currentStep() <= u.last_totp_step) await new Promise((r) => setTimeout(r, 1000));
  return totpAt(secret, currentStep());
}

export async function addToCartFromDish(page: Page, path: string, size: string, opts: { jar?: boolean; gift?: boolean; qty?: number } = {}) {
  await page.goto(path);
  await page.getByRole("radio", { name: new RegExp(`^${size}`) }).check();
  if (opts.jar) await page.getByRole("radio", { name: /Reusable glass jar/ }).check();
  if (opts.gift) await page.getByRole("checkbox", { name: /gift wrap/i }).check();
  for (let i = 1; i < (opts.qty ?? 1); i++) await page.getByRole("button", { name: "Increase quantity" }).click();
  await page.getByRole("button", { name: /Add to cart/ }).click();
  await expect(page.getByText("Added to your cart.")).toBeVisible();
}

export async function fillDelivery(page: Page, who = { name: "Priya Raman", phone: "9876543210", email: "priya@example.com" }, pincode = "600004") {
  await page.getByLabel("House / flat, street *").fill("12, 3rd Cross Street, Mylapore");
  await page.getByLabel("City / town *").fill("Chennai");
  await page.getByLabel("PIN code *").fill(pincode);
  await expect(page.getByText(/We deliver to Tamil Nadu/)).toBeVisible();
  await page.getByLabel("Full name *").fill(who.name);
  await page.getByLabel("Mobile number *").fill(who.phone);
  await page.getByLabel("Email for receipt *").fill(who.email);
}

export async function payOnMockGateway(page: Page, card = "6074 8200 0000 0006") {
  await expect(page.getByText("TEST MODE — simulated payment gateway")).toBeVisible();
  await page.getByLabel("Card number").fill(card);
  await page.getByRole("button", { name: "Pay now" }).click();
}

export function mailboxFor(email: string) {
  if (!existsSync(".mailbox")) return [];
  return readdirSync(".mailbox").map((f) => JSON.parse(readFileSync(`.mailbox/${f}`, "utf8"))).filter((m) => m.to === email);
}

export async function staffPage(context: BrowserContext) {
  const page = await context.newPage();
  await page.goto("/staff");
  return page;
}
