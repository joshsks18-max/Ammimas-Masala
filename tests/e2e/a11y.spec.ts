import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { addToCartFromDish } from "./util";

const PAGES = ["/", "/menu", "/menu/masalas", "/menu/masalas/signature-chilli-powder", "/cart", "/checkout", "/track", "/policies", "/staff/login"];

for (const path of PAGES) {
  test(`axe: no WCAG 2.1 AA violations on ${path}`, async ({ page }) => {
    if (path === "/cart" || path === "/checkout") await addToCartFromDish(page, "/menu/ghee/homemade-ghee", "250 g");
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const summary = r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} × ${v.nodes[0]?.target.join(" ")}`);
    expect(summary).toEqual([]);
  });
}

test("keyboard only: skip link, visible focus, choose options and add to cart", async ({ page }) => {
  await page.goto("/menu/masalas/signature-chilli-powder");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  const outline = await skip.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");
  await page.keyboard.press("Enter");
  // Tab to the size radios and switch size with arrow keys
  const firstSize = page.getByRole("radio", { name: /^250 g/ });
  await firstSize.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("radio", { name: /^500 g/ })).toBeChecked();
  const focusRing = await page.getByRole("radio", { name: /^500 g/ }).evaluate((el) => getComputedStyle(el.closest("label")!).outlineStyle);
  expect(focusRing).not.toBe("none");
  await page.getByRole("button", { name: "Increase quantity" }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: /Add to cart/ }).focus();
  await page.keyboard.press("Enter");
  // Screen-reader announcement of the cart update
  await expect(page.locator('[role="status"][aria-live="polite"]').last()).toContainText("Added 2 × Signature Chilli Powder");
});

test("checkout errors are announced and fields are labelled", async ({ page }) => {
  await addToCartFromDish(page, "/menu/ghee/homemade-ghee", "250 g");
  await page.goto("/checkout");
  await page.getByRole("button", { name: /Pay .* securely/ }).click();
  const banner = page.locator("#checkout-banner");
  await expect(banner).toHaveAttribute("role", "alert");
  await expect(banner).toContainText("Please fix");
  await expect(banner).toBeFocused();
  await expect(page.getByLabel("Full name *")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Full name *")).toHaveAttribute("aria-describedby", "name-error");
});

test("touch targets on the phone menu are at least 44 px", async ({ page }) => {
  await page.goto("/menu");
  const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("main a, main button, main input, header a")]
    .filter((el) => el.offsetParent !== null && !el.closest(".card-body h3"))
    .map((el) => ({ t: el.textContent?.trim().slice(0, 30), h: el.getBoundingClientRect().height }))
    .filter((x) => x.h > 0 && x.h < 44));
  expect(small).toEqual([]);
});
