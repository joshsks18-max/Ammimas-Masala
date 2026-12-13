// The six launch journeys, run in a real browser against the local Razorpay-compatible test gateway.
import { test, expect, type Page } from "@playwright/test";
import { addToCart, fillDelivery, fillPickup, mailsTo, sql, waitFor } from "./util";

const orderTokenFrom = (url: string) => url.split("/order/")[1]?.split(/[?#]/)[0];

async function goToGateway(page: Page) {
  await page.goto("/cart");
  await page.getByTestId("go-checkout").click();
  await expect(page).toHaveURL(/\/checkout/);
}

async function pressPay(page: Page) {
  await page.getByTestId("place-order").click();
  await expect(page).toHaveURL(/\/pay\//);
  await page.getByTestId("pay-button").click();
  await expect(page).toHaveURL(/\/test-gateway\//);
}

test("1. customise a dish, pay, get confirmation, see a staff update on the tracking page", async ({ page, browser }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Home tastes like a second.helping\./);
  // Hero pair: 500 g ghee + 500 g podi = ₹850; switch ghee to 1 kg = ₹1,250 (each at its own retail price)
  await expect(page.getByTestId("pair-total")).toHaveText("₹850");
  await page.getByRole("button", { name: /^Ghee\W*choose a pack size/ }).click();
  await expect(page.getByTestId("pair-ghee-500g")).toBeFocused();
  await page.getByTestId("pair-ghee-1kg").check({ force: true });
  await expect(page.getByTestId("pair-total")).toHaveText("₹1,250");
  await page.getByTestId("pair-add").click();
  await expect(page.getByTestId("announcer")).toContainText("Added Ammima's Ghee 1 kg and Curry Leaf Idli Podi 500 g");

  // Product page: 500 g ghee with a free message card, quantity 2 → running total updates
  await page.goto("/products/homemade-ghee");
  await page.getByRole("radio", { name: /500 g/ }).check({ force: true });
  await expect(page.getByTestId("running-total")).toHaveText("₹450");
  await page.getByRole("checkbox", { name: /Handwritten message card/ }).check({ force: true });
  await page.getByRole("button", { name: "Increase quantity" }).click();
  await expect(page.getByTestId("running-total")).toHaveText("₹900");
  await page.getByTestId("add-to-cart").click();
  await expect(page.getByTestId("announcer")).toContainText("Added 2 × Ammima's Ghee");

  // Cart survives a refresh
  await page.goto("/cart");
  await page.reload();
  await expect(page.getByTestId("cart-subtotal")).toHaveText("₹2,150");

  await page.getByTestId("go-checkout").click();
  await fillDelivery(page, "110001", "New Delhi"); // Delhi: rest-of-India zone, sample ₹80, no free shipping
  await expect(page.getByTestId("delivery-fee")).toHaveText("₹80");
  await expect(page.getByTestId("checkout-total")).toHaveText("₹2,230");
  await pressPay(page);
  await expect(page.getByTestId("gateway-amount")).toHaveText("₹2,230");
  await page.getByTestId("gw-success").click();

  await expect(page).toHaveURL(/\/order\//);
  await expect(page.getByTestId("order-status-heading")).toContainText("confirmed");
  await expect(page.getByTestId("order-total")).toHaveText("₹2,230");
  const token = orderTokenFrom(page.url())!;
  const ref = (await page.getByText(/^Order AM-/).first().textContent())!.replace("Order ", "").trim();

  // Cart cleared after confirmed payment
  await page.goto("/cart");
  await expect(page.getByText("Your bag is empty.")).toBeVisible();

  // Receipt email with private tracking link
  const mail = await waitFor(async () => mailsTo("priya@example.test").filter((m) => m.subject.includes(ref)), (m) => m.length > 0);
  expect(mail[0].text).toContain(`/order/${token}`);

  // Kitchen staff accepts and advances the order
  const staffCtx = await browser.newContext({ storageState: "tests/e2e/.auth/kitchen.json" });
  const staff = await staffCtx.newPage();
  await staff.goto("/staff");
  const card = staff.locator(`[data-testid="staff-order"][data-ref="${ref}"]`);
  await expect(card).toContainText("Curry Leaf Idli Podi");
  await expect(card).toContainText("Handwritten message card");
  await expect(card).toContainText("DELIVERY · 110001");
  await card.getByLabel(/Message to customer/).fill("Packing your ghee and podi today!");
  await card.getByTestId("accept-order").click();
  await expect(staff.locator(`[data-testid="staff-order"][data-ref="${ref}"]`).getByTestId("advance-order")).toBeVisible();
  await staff.locator(`[data-testid="staff-order"][data-ref="${ref}"]`).getByTestId("advance-order").click();
  await expect(staff.locator(`[data-testid="staff-order"][data-ref="${ref}"]`)).toContainText("Being prepared & packed");

  // Customer's tracking page shows the timestamped staff updates (no timer involved)
  await page.goto(`/order/${token}`);
  await expect(page.getByTestId("order-status-heading")).toHaveText("Being prepared & packed");
  await expect(page.getByTestId("updates")).toContainText("Packing your ghee and podi today!");
  await expect(page.getByTestId("timeline").getByText("Accepted by the kitchen")).toBeVisible();
  await page.screenshot({ path: "reports/screens/j1-tracking.png", fullPage: true });
  await staffCtx.close();
});

test("2. customer closes the tab right after paying — kitchen still gets exactly one paid order", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await addToCart(page, "signature-chilli-powder", /500 g/, { options: [/Handwritten message card/] });
  await goToGateway(page);
  await fillPickup(page);
  await pressPay(page);
  const providerOrderId = page.url().split("/test-gateway/")[1];
  const resp = page.waitForResponse((r) => r.url().includes("/api/test-gateway/pay"));
  await page.getByTestId("gw-success").click();
  await resp;
  await ctx.close(); // gone before the browser could return to the store

  const rows = await waitFor(
    () => sql<{ status: string; id: string; ref: string }>(`SELECT o.status, o.id, o.ref FROM "Order" o JOIN "Payment" p ON p."orderId" = o.id WHERE p."providerOrderId" = $1`, [providerOrderId]),
    (r) => r[0]?.status === "PAID",
  );
  expect(rows[0].status).toBe("PAID");
  await new Promise((r) => setTimeout(r, 1500)); // allow duplicate webhook deliveries to land
  const [{ n: paidEvents }] = await sql<{ n: number }>(`SELECT count(*)::int n FROM "OrderEvent" WHERE "orderId" = $1 AND type = 'PAID'`, [rows[0].id]);
  const [{ n: receipts }] = await sql<{ n: number }>(`SELECT count(*)::int n FROM "Notification" WHERE "orderId" = $1 AND kind = 'RECEIPT'`, [rows[0].id]);
  const [{ n: webhooks }] = await sql<{ n: number }>(`SELECT count(*)::int n FROM "PaymentWebhookEvent" WHERE "processedAt" IS NOT NULL`);
  expect(paidEvents).toBe(1);
  expect(receipts).toBe(1);
  expect(webhooks).toBeGreaterThanOrEqual(2);

  const staffCtx = await browser.newContext({ storageState: "tests/e2e/.auth/kitchen.json" });
  const staff = await staffCtx.newPage();
  await staff.goto("/staff");
  await expect(staff.locator(`[data-testid="staff-order"][data-ref="${rows[0].ref}"]`)).toHaveCount(1);
  await expect(staff.locator(`[data-testid="staff-order"][data-ref="${rows[0].ref}"]`)).toContainText("Handwritten message card");
  await staffCtx.close();
});

test("3. declined payment keeps the cart and sends nothing to the kitchen", async ({ page, browser }) => {
  await addToCart(page, "organic-turmeric-powder", /500 g/);
  await goToGateway(page);
  await fillDelivery(page);
  await pressPay(page);
  await page.getByTestId("gw-decline").click();
  await expect(page.getByTestId("payment-declined")).toBeVisible();
  await expect(page.getByTestId("payment-declined")).toContainText("No money was taken");
  const token = orderTokenFrom(page.url())!;

  await page.getByTestId("back-to-cart").click();
  await expect(page.getByTestId("cart-lines")).toContainText("Turmeric Powder (Organic)");

  const [o] = await sql<{ id: string; status: string; ref: string; released: Date | null }>(`SELECT id, status, ref, "releasedToKitchenAt" released FROM "Order" WHERE "customerName" = 'Priya Raman' ORDER BY "createdAt" DESC LIMIT 1`);
  expect(o.status).toBe("PENDING_PAYMENT");
  expect(o.released).toBeNull();
  const [{ n }] = await sql<{ n: number }>(`SELECT count(*)::int n FROM "Notification" WHERE "orderId" = $1`, [o.id]);
  expect(n).toBe(0);
  const staffCtx = await browser.newContext({ storageState: "tests/e2e/.auth/kitchen.json" });
  const staff = await staffCtx.newPage();
  await staff.goto("/staff");
  await expect(staff.locator(`[data-ref="${o.ref}"]`)).toHaveCount(0);
  await staffCtx.close();

  // Recover: try again from the order page and succeed
  await page.goto(`/order/${token}`);
  await page.getByTestId("retry-payment").click();
  await page.getByTestId("pay-button").click();
  await page.getByTestId("gw-success").click();
  await expect(page.getByTestId("order-status-heading")).toContainText("confirmed");
});

test("4. two customers race for the last jar — one is charged, the other is told before paying", async ({ browser }) => {
  const started = new Date(); // journey 1 also buys 500 g ghee, so only count orders from this race
  await sql(`UPDATE "ProductVariant" SET "stockQty" = 1, "soldOut" = false WHERE id = 'v_homemade-ghee_500g'`);
  const mk = async () => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await addToCart(page, "homemade-ghee", /500 g/);
    await addToCart(page, "all-in-one-curry-masala", /500 g/);
    await goToGateway(page);
    await fillDelivery(page);
    return { ctx, page };
  };
  const a = await mk();
  const b = await mk();
  await Promise.all([a.page.getByTestId("place-order").click(), b.page.getByTestId("place-order").click()]);
  await Promise.all([a.page.waitForURL(/\/pay\/|\/checkout/), b.page.waitForURL(/\/pay\/|\/checkout/)]);
  await a.page.waitForTimeout(1500);
  const onPay = [a, b].filter((x) => x.page.url().includes("/pay/"));
  const blocked = [a, b].filter((x) => !x.page.url().includes("/pay/"));
  expect(onPay).toHaveLength(1);
  expect(blocked).toHaveLength(1);
  const loser = blocked[0].page;
  await expect(loser.getByTestId("checkout-error")).toContainText("just sold out");
  await expect(loser.getByTestId("summary-problem")).toContainText("Sold out");
  // Loser keeps the rest of the order and can pay for it
  await loser.getByTestId("summary-problem").getByRole("button", { name: "Remove" }).click();
  await expect(loser.getByTestId("summary-lines")).not.toContainText("Ammima's Ghee");
  await loser.getByTestId("place-order").click();
  await expect(loser).toHaveURL(/\/pay\//);
  await expect(loser.getByTestId("pay-total")).toHaveText("₹439"); // ₹399 masala + ₹40 sample Chennai delivery

  const winner = onPay[0].page;
  await winner.getByTestId("pay-button").click();
  await winner.getByTestId("gw-success").click();
  await expect(winner.getByTestId("order-status-heading")).toContainText("confirmed");
  const [v] = await sql<{ stockQty: number }>(`SELECT "stockQty" FROM "ProductVariant" WHERE id = 'v_homemade-ghee_500g'`);
  expect(v.stockQty).toBe(0);
  // Exactly one order containing the last jar was charged
  const charged = await sql(`SELECT o.id FROM "Order" o JOIN "OrderItem" i ON i."orderId" = o.id WHERE i."variantId" = 'v_homemade-ghee_500g' AND o.status NOT IN ('PENDING_PAYMENT','EXPIRED') AND o."createdAt" >= $1`, [started]);
  expect(charged).toHaveLength(1);
  // A new visitor sees it sold out
  const c = await browser.newPage();
  await c.goto("/products/homemade-ghee");
  await expect(c.getByRole("radio", { name: /500 g/ })).toBeDisabled();
  await Promise.all([a.ctx.close(), b.ctx.close(), c.close()]);
});

test("5. a guest can't open someone else's order; kitchen staff can't reach owner-only screens", async ({ page, browser, request }) => {
  const fake = "A".repeat(43);
  expect((await page.goto(`/order/${fake}`))!.status()).toBe(404);
  expect((await request.post(`/api/orders/${fake}/refresh`, { headers: { Origin: "http://localhost:3100" } })).status()).toBe(404);
  const [anyOrder] = await sql<{ ref: string; id: string }>(`SELECT ref, id FROM "Order" LIMIT 1`);
  expect((await page.goto(`/order/${anyOrder.ref}`))!.status()).toBe(404); // order number is not a key
  await page.goto("/staff");
  await expect(page).toHaveURL(/\/staff\/login/);
  await page.goto(`/staff/orders/${anyOrder.id}`);
  await expect(page).toHaveURL(/\/staff\/login/);
  // Cross-site POST to customer APIs is rejected
  expect((await request.post("/api/checkout", { headers: { Origin: "https://evil.example" }, data: {} })).status()).toBe(403);

  const kitchen = await (await browser.newContext({ storageState: "tests/e2e/.auth/kitchen.json" })).newPage();
  expect((await kitchen.goto("/staff/settings"))!.status()).toBe(404);
  await kitchen.goto("/staff/products");
  await expect(kitchen.getByText("Prices can only be changed by the owner.")).toBeVisible();
  await expect(kitchen.getByRole("button", { name: "Save price" })).toHaveCount(0);
  await expect(kitchen.getByRole("link", { name: "Settings" })).toHaveCount(0);

  const owner = await (await browser.newContext({ storageState: "tests/e2e/.auth/owner.json" })).newPage();
  expect((await owner.goto("/staff/settings"))!.status()).toBe(200);
  await expect(owner.getByRole("heading", { name: "Launch approval" })).toBeVisible();
});


test("7. search, wishlist, and a wholesale quote request that staff can see", async ({ page, browser }) => {
  await page.goto("/search?q=podi");
  await expect(page.getByText(/1 product matches/)).toBeVisible();
  await page.getByRole("link", { name: "Curry Leaf Idli Podi" }).click();
  await page.getByTestId("wishlist-toggle").click();
  await expect(page.getByTestId("wishlist-toggle")).toHaveAttribute("aria-pressed", "true");
  await page.goto("/wishlist");
  await expect(page.getByRole("link", { name: "Curry Leaf Idli Podi" })).toBeVisible();

  await page.goto("/gifting?type=WHOLESALE");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Enter your name")).toBeVisible();
  await page.getByLabel("Your name").fill("Test Buyer");
  await page.getByLabel("Business name").fill("E2E Test Mess");
  await page.getByLabel("Mobile number").fill("9876501234");
  await page.getByLabel("Products and monthly quantities").fill("10 kg idli podi per month");
  await page.getByRole("checkbox", { name: /Contact me about this request/ }).check();
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Request sent.")).toBeVisible();

  const kitchen = await (await browser.newContext({ storageState: "tests/e2e/.auth/kitchen.json" })).newPage();
  await kitchen.goto("/staff/enquiries");
  await expect(kitchen.getByText("E2E Test Mess")).toBeVisible();
});
