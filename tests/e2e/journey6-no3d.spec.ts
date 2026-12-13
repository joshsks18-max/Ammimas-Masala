// Journey 6: narrow phone, WebGL disabled — full purchase must work without downloading 3D.
import { test, expect } from "@playwright/test";
import { fillPickup } from "./util";
import type { Page } from "@playwright/test";

async function pressPay(page: Page) {
  await page.getByTestId("place-order").click();
  await expect(page).toHaveURL(/\/pay\//);
  await page.getByTestId("pay-button").click();
  await expect(page).toHaveURL(/\/test-gateway\//);
}

test.use({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH || undefined, args: ["--disable-webgl", "--disable-webgl2", "--disable-3d-apis"] } });


  test("completes the whole purchase without the 3D model", async ({ page }) => {
    const heavy: string[] = [];
    page.on("request", (r) => {
      if (/\.glb|three|jar-scene/i.test(r.url())) heavy.push(r.url());
    });
    await page.goto("/");
    // First screen: business name, the headline and the shop link fit at 320 px
    for (const loc of [page.getByRole("link", { name: /Ammima's Masala home/ }), page.getByRole("heading", { level: 1 }), page.getByRole("link", { name: "Shop", exact: true }).first()]) {
      await expect(loc).toBeInViewport({ ratio: 1 });
    }
    await page.screenshot({ path: "reports/screens/j6-first-screen-320.png" });
    await page.goto("/products/homemade-ghee");
    await page.getByTestId("view-3d").click();
    await expect(page.getByText("3D view isn’t supported on this device")).toBeVisible();

    await page.goto("/shop");
    await page.getByRole("link", { name: "Green Chilli Coriander Ginger Garlic Paste (Signature)" }).click();
    await page.getByRole("radio", { name: /500 g/ }).check({ force: true });
    await page.getByTestId("add-to-cart").click();
    await page.getByRole("link", { name: /View bag/ }).click();
    await page.getByTestId("go-checkout").click();
    await fillPickup(page);
    await expect(page.getByTestId("checkout-total")).toHaveText("₹399"); // pickup: no delivery fee
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await pressPay(page);
    await page.getByTestId("gw-success").click();
    await expect(page.getByTestId("order-status-heading")).toContainText("confirmed");
    await expect(page.getByTestId("promised-time")).toBeVisible();
    await page.screenshot({ path: "reports/screens/j6-confirmation-320.png", fullPage: true });
    expect(heavy).toEqual([]);
  });
