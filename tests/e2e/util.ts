import { expect, type Page } from "@playwright/test";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import pg from "pg";

export async function sql<T = Record<string, unknown>>(q: string, params: unknown[] = []): Promise<T[]> {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(q, params)).rows as T[];
  } finally {
    await c.end();
  }
}

export async function addToCart(page: Page, slug: string, sizeLabel: RegExp, opts: { options?: RegExp[]; qty?: number } = {}) {
  await page.goto(`/products/${slug}`);
  await page.getByRole("radio", { name: sizeLabel }).check({ force: true });
  for (const o of opts.options ?? []) await page.getByRole("checkbox", { name: o }).or(page.getByRole("radio", { name: o })).first().check({ force: true });
  for (let i = 1; i < (opts.qty ?? 1); i++) await page.getByRole("button", { name: "Increase quantity" }).click();
  await page.getByTestId("add-to-cart").click();
  await expect(page.getByTestId("announcer")).toContainText("Added");
}

export async function fillDelivery(page: Page, pin = "600004", city = "Chennai") {
  await page.getByLabel("Full name").fill("Priya Raman");
  await page.getByLabel("Mobile number").fill("9876543210");
  await page.getByLabel("Email").fill("priya@example.test");
  await page.getByLabel("PIN code").fill(pin);
  await page.getByLabel("PIN code").blur();
  await page.getByLabel("House / flat, street").fill("14 Kutchery Road, Mylapore");
  await page.getByLabel("City").fill(city);
  await expect(page.getByTestId("delivery-check")).toContainText("We deliver to", { timeout: 15000 });
}

export async function fillPickup(page: Page) {
  await page.getByRole("radio", { name: /Pickup in Chennai/ }).check({ force: true });
  await page.getByLabel("Full name").fill("Arun K");
  await page.getByLabel("Mobile number").fill("9123456780");
  await page.getByLabel("Email").fill("arun@example.test");
  const select = page.getByLabel("Collection time");
  const value = await select.locator("option").nth(1).getAttribute("value");
  await select.selectOption(value!);
}

export function mailsTo(addr: string) {
  if (!existsSync(".mail-e2e")) return [];
  return readdirSync(".mail-e2e").map((f) => JSON.parse(readFileSync(`.mail-e2e/${f}`, "utf8"))).filter((m) => m.to === addr);
}

export async function waitFor<T>(fn: () => Promise<T>, ok: (v: T) => boolean, ms = 15000): Promise<T> {
  const end = Date.now() + ms;
  let v = await fn();
  while (!ok(v) && Date.now() < end) {
    await new Promise((r) => setTimeout(r, 300));
    v = await fn();
  }
  return v;
}
