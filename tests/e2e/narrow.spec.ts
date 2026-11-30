import { test, expect } from "@playwright/test";
import { sql } from "./util";

/** J6: 320 px phone, WebGL disabled: complete a pickup purchase without the 3D model ever downloading. */
test("J6: narrow phone with 3D unavailable completes the whole purchase", async ({ page }) => {
  const threeRequests: string[] = [];
  page.on("request", (r) => { if (/three|three-scene/i.test(r.url())) threeRequests.push(r.url()); });

  await page.goto("/");
  // First screen shows dish image, business name, availability and the Order now button
  const vh = page.viewportSize()!.height;
  for (const loc of [page.locator(".hero-media img"), page.getByRole("heading", { level: 1 }), page.locator(".availability"), page.getByRole("link", { name: "Order now" })]) {
    const box = await loc.boundingBox();
    expect(box, "visible on first screen").not.toBeNull();
    expect(box!.y).toBeLessThan(vh);
  }
  // No horizontal scrolling at 320 px
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  // 3D gracefully unavailable
  await page.getByRole("button", { name: "View in 3D" }).click();
  await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText("3D view isn't supported");
  await page.getByRole("button", { name: "Close 3D view" }).click();

  await page.getByRole("link", { name: "Order now" }).click();
  await page.getByRole("link", { name: "All-in-One Curry Masala (Gravy)" }).click();
  await page.getByRole("radio", { name: /^250 g/ }).check();
  await page.getByRole("button", { name: /Add to cart/ }).click();
  await page.getByRole("link", { name: "View cart" }).click();
  await page.getByRole("link", { name: "Checkout as guest" }).click();

  await page.getByRole("radio", { name: /^Pickup/ }).check();
  await expect(page.getByText("Pickup location")).toBeVisible();
  await page.locator(".slot").first().click();
  await page.getByLabel("Full name *").fill("Meena K");
  await page.getByLabel("Mobile number *").fill("98765 00031");
  await page.getByLabel("Email for receipt *").fill("meena@example.com");
  await expect(page.locator(".totals")).toContainText("Pickup");
  await page.getByRole("button", { name: /Pay ₹155 securely/ }).click();

  await page.getByRole("radio", { name: "UPI" }).check();
  await page.getByLabel("UPI ID").fill("success@razorpay");
  await page.getByRole("button", { name: "Pay now" }).click();
  await expect(page.locator(".status-pill")).toHaveText("Order received");
  await expect(page.getByRole("heading", { name: "Pickup" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  const ref = (await page.locator(".eyebrow").first().textContent())!.replace("Order ", "").trim();
  const [o] = await sql<{ fulfillment: string; pickup_slot_start: Date | null; status: string }>("select fulfillment, pickup_slot_start, status from orders where ref = $1", [ref]);
  expect(o.fulfillment).toBe("PICKUP");
  expect(o.pickup_slot_start).not.toBeNull();
  expect(o.status).toBe("PAID");
  expect(threeRequests, "3D model/library never downloaded").toEqual([]);
});
