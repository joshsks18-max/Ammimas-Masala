import { test, expect } from "@playwright/test";
import { STAFF, PORT } from "./env";
import { addToCartFromDish, fillDelivery, mailboxFor, payOnMockGateway, sql, waitFor } from "./util";

const CHILLI = "/menu/masalas/signature-chilli-powder";
const GHEE = "/menu/ghee/homemade-ghee";
const kitchenVisible = async (ref: string) =>
  (await sql<{ n: number }>("select count(*)::int n from orders where ref = $1 and status not in ('PENDING_PAYMENT','EXPIRED','CANCELLED')", [ref]))[0].n;

test.describe.configure({ mode: "serial" });

test("J1: customise a dish, pay with RuPay, get confirmation + receipt, and see a staff update on tracking", async ({ page, browser }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Order now" }).click();
  await expect(page).toHaveURL(/\/menu$/);
  await page.getByRole("link", { name: "Signature Chilli Powder" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Signature Chilli Powder" })).toBeVisible();

  // Running total follows the options (server prices verified at checkout).
  await page.getByRole("radio", { name: /^500 g/ }).check();
  await expect(page.getByRole("button", { name: /Add to cart/ })).toContainText("₹245");
  await page.getByRole("radio", { name: /Reusable glass jar/ }).check();
  await expect(page.getByRole("button", { name: /Add to cart/ })).toContainText("₹285");
  await page.getByRole("checkbox", { name: /gift wrap/i }).check();
  await page.getByRole("button", { name: "Increase quantity" }).click();
  await expect(page.getByRole("button", { name: /Add to cart/ })).toContainText("₹630");
  await page.getByRole("button", { name: /Add to cart/ }).click();
  await expect(page.getByRole("link", { name: /Cart\s*2 items?/ })).toBeVisible();

  // Cart survives a refresh.
  await page.reload();
  await expect(page.getByRole("link", { name: /Cart\s*2 items?/ })).toBeVisible();

  await page.goto("/checkout");
  await fillDelivery(page);
  await expect(page.locator(".totals .grand")).toContainText("₹630");
  await expect(page.locator(".totals")).toContainText("Includes GST");
  await expect(page.locator(".totals")).toContainText("Free");
  await page.getByRole("button", { name: /Pay ₹630 securely/ }).click();
  await payOnMockGateway(page);

  await expect(page).toHaveURL(/\/track#AM-/);
  await expect(page.getByRole("heading", { name: /Thank you, Priya!/ })).toBeVisible();
  await expect(page.locator(".status-pill")).toHaveText("Order received");
  const ref = (await page.locator(".eyebrow").first().textContent())!.replace("Order ", "").trim();
  await expect(page.getByRole("link", { name: /Cart\s*0 items?/ })).toBeVisible(); // cart cleared after confirmed payment

  // Saved items & prices
  const [order] = await sql<{ id: string; total_paise: number; status: string }>("select id, total_paise, status from orders where ref = $1", [ref]);
  expect(order.total_paise).toBe(63000);
  const items = await sql<{ unit_price_paise: number; modifiers: { label: string }[] }>("select unit_price_paise, modifiers from order_items where order_id = $1", [order.id]);
  expect(items[0].unit_price_paise).toBe(31500);
  expect(items[0].modifiers.map((m) => m.label)).toEqual(["Reusable glass jar", "Festive gift wrap with handwritten note"]);

  // Receipt email with a private tracking link
  const mails = await waitFor(async () => mailboxFor("priya@example.com"), (m) => m.length > 0);
  expect(mails).toHaveLength(1);
  expect(mails[0].text).toContain(`http://localhost:${PORT}/track#${ref}.`);

  // Kitchen accepts and starts preparing from the dashboard
  const kitchen = await browser.newContext({ storageState: STAFF.kitchen.state });
  const k = await kitchen.newPage();
  await k.goto("/staff");
  const card = k.locator("article.order-card", { hasText: ref });
  await expect(card).toContainText("Reusable glass jar");
  await expect(card).toContainText("Delivery");
  await card.getByRole("button", { name: "Accept order" }).click();
  await k.getByRole("tab", { name: /In progress/ }).click();
  await k.locator("article.order-card", { hasText: ref }).getByRole("button", { name: "Start preparing" }).click();
  await expect(k.getByRole("status").filter({ hasText: `${ref}:` })).toBeVisible();

  // Customer's tracking page shows the saved staff updates (no timer-based progress)
  await page.reload();
  await expect(page.locator(".status-pill")).toHaveText(/Being prepared/);
  await expect(page.locator(".timeline")).toContainText("Accepted by the kitchen");
  await expect(page.locator(".timeline")).toContainText("Ammima's kitchen");
  await kitchen.close();
});

test("J2: customer closes the tab right after paying — kitchen still gets exactly one paid order", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await addToCartFromDish(page, GHEE, "250 g");
  await page.goto("/checkout");
  await fillDelivery(page, { name: "Closed Tab", phone: "9876500011", email: "closedtab@example.com" });
  await page.getByRole("button", { name: /Pay .* securely/ }).click();
  await page.waitForURL(/\/pay\/mock\//);
  await expect(page.getByText("TEST MODE — simulated payment gateway")).toBeVisible();
  const [mock] = await sql<{ id: string; receipt: string }>("select id, receipt from mock_gateway_orders where id = $1", [new URL(page.url()).pathname.split("/").pop()]);
  // Pay and close the browser before the redirect/verify step can run.
  await page.getByLabel("Card number").fill("6074 8200 0000 0006");
  await Promise.all([page.waitForResponse((r) => r.url().includes("/api/mock-gateway/pay")), page.getByRole("button", { name: "Pay now" }).click()]);
  await ctx.close();

  const ref = mock.receipt;
  await waitFor(() => kitchenVisible(ref), (n) => n === 1, 30_000);
  await new Promise((r) => setTimeout(r, 4000)); // let the duplicate webhook delivery and the sweep run too
  expect(await kitchenVisible(ref)).toBe(1);
  const events = await sql<{ n: number }>("select count(*)::int n from payment_events where provider_order_id = $1", [mock.id]);
  expect(events[0].n).toBe(1); // the duplicate delivery was recognised by event id
  const receipts = await sql<{ n: number }>("select count(*)::int n from notifications n join orders o on o.id = n.order_id where o.ref = $1 and n.kind = 'receipt'", [ref]);
  expect(receipts[0].n).toBe(1);
  const evts = await sql<{ n: number }>("select count(*)::int n from order_events e join orders o on o.id = e.order_id where o.ref = $1 and e.status = 'PAID'", [ref]);
  expect(evts[0].n).toBe(1);
});

test("J3: a declined payment keeps the cart and sends nothing to the kitchen", async ({ page }) => {
  await addToCartFromDish(page, GHEE, "500 g");
  await page.goto("/checkout");
  await fillDelivery(page, { name: "Declined Card", phone: "9876500012", email: "declined@example.com" });
  await page.getByRole("button", { name: /Pay .* securely/ }).click();
  await page.waitForURL(/\/pay\/mock\//);
  const mockId = new URL(page.url()).pathname.split("/").pop();
  const [mock] = await sql<{ id: string; receipt: string }>("select id, receipt from mock_gateway_orders where id = $1", [mockId]);
  await payOnMockGateway(page, "4000 0000 0000 0002");
  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)').filter({ hasText: "declined" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Cart\s*1 items?/ })).toBeVisible();
  await expect(page.getByLabel("Full name *")).toHaveValue("Declined Card"); // details kept
  await waitFor(() => sql<{ n: number }>("select count(*)::int n from payments where provider_order_id = $1 and status = 'failed'", [mock.id]), (r) => r[0].n === 1);
  expect(await kitchenVisible(mock.receipt)).toBe(0);

  // Retry succeeds with the same order (no duplicate order or reservation)
  await page.getByRole("button", { name: /Pay .* securely/ }).click();
  await page.waitForURL(/\/pay\/mock\//);
  const [mock2] = await sql<{ id: string; receipt: string }>("select id, receipt from mock_gateway_orders where id = $1", [new URL(page.url()).pathname.split("/").pop()]);
  await payOnMockGateway(page);
  await expect(page.locator(".status-pill")).toHaveText("Order received");
  expect(mock2.receipt).toBe(mock.receipt);
});

test("J3b: delayed bank confirmation shows a pending state with 'Check again', then confirms from the saved provider event", async ({ page }) => {
  await addToCartFromDish(page, GHEE, "250 g");
  await page.goto("/checkout");
  await fillDelivery(page, { name: "Slow Bank", phone: "9876500013", email: "slowbank@example.com" });
  await page.getByRole("button", { name: /Pay .* securely/ }).click();
  await payOnMockGateway(page, "4000 0000 0000 3220");
  await expect(page.getByRole("heading", { name: "Confirming your payment…" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Check again" })).toBeVisible();
  await expect(page.getByText("Please don't pay again")).toBeVisible();
  await expect(page.locator(".status-pill")).toHaveText("Order received", { timeout: 30_000 });
});

test("J4: two customers try to buy the last 1 kg chilli powder — one is charged, the other is stopped before paying", async ({ browser }) => {
  const [v] = await sql<{ id: number }>("select v.id from variants v join products p on p.id = v.product_id where p.slug = 'signature-chilli-powder' and v.label like '1 kg%'");
  await sql("update variants set stock = 1 where id = $1", [v.id]);
  const ctxA = await browser.newContext(); const ctxB = await browser.newContext();
  const a = await ctxA.newPage(); const b = await ctxB.newPage();
  await addToCartFromDish(a, CHILLI, "1 kg");
  await addToCartFromDish(b, CHILLI, "1 kg");
  await addToCartFromDish(b, GHEE, "250 g"); // B also has another item
  for (const [p, who] of [[a, { name: "Arun A", phone: "9876500021", email: "arun@example.com" }], [b, { name: "Bala B", phone: "9876500022", email: "bala@example.com" }]] as const) {
    await p.goto("/checkout"); await fillDelivery(p, who);
  }
  const before = (await sql<{ n: number }>("select count(*)::int n from mock_gateway_orders"))[0].n;
  await Promise.all([a.getByRole("button", { name: /Pay .* securely/ }).click(), b.getByRole("button", { name: /Pay .* securely/ }).click()]);
  await Promise.race([a.waitForURL(/\/pay\/mock\//), b.waitForURL(/\/pay\/mock\//)]);
  const winner = a.url().includes("/pay/mock/") ? a : b;
  const loser = winner === a ? b : a;
  await expect(loser.locator("#checkout-banner")).toContainText(/just bought the last one|no longer available/i);
  await expect(loser.locator(".line.has-issue")).toContainText("Signature Chilli Powder");
  expect((await sql<{ n: number }>("select count(*)::int n from mock_gateway_orders"))[0].n).toBe(before + 1); // only one payment ever started
  await payOnMockGateway(winner);
  await expect(winner.locator(".status-pill")).toHaveText("Order received");
  expect((await sql<{ stock: number }>("select stock from variants where id = $1", [v.id]))[0].stock).toBe(0);
  if (loser === b) {
    // The loser keeps the rest of the order and can buy it
    await loser.locator(".line.has-issue").getByRole("button", { name: "Remove" }).click();
    await expect(loser.locator(".line")).toHaveCount(1);
    await loser.getByRole("button", { name: /Pay .* securely/ }).click();
    await payOnMockGateway(loser);
    await expect(loser.locator(".status-pill")).toHaveText("Order received");
  }
  // Menu now shows the size as sold out
  await a.goto(CHILLI);
  await expect(a.getByRole("radio", { name: /^1 kg/ })).toBeDisabled();
  await ctxA.close(); await ctxB.close();
});

test("J5: guests can't read other orders; kitchen staff can't perform owner-only actions", async ({ page, browser, request }) => {
  const [o] = await sql<{ ref: string }>("select ref from orders where status <> 'PENDING_PAYMENT' order by created_at limit 1");
  // Guest with a forged token
  const forged = await request.post("/api/track", { data: { token: `${o.ref}.${"a".repeat(32)}` } });
  expect(forged.status()).toBe(404);
  expect(JSON.stringify(await forged.json())).not.toContain("Priya");
  await page.goto(`/track#${o.ref}.${"b".repeat(32)}`);
  await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText("couldn't find that order");
  // Guest on staff APIs
  expect((await request.get("/api/staff/orders")).status()).toBe(401);
  expect((await request.post("/api/staff/catalog", { headers: { Origin: `http://localhost:${PORT}` }, data: { action: "product-availability", productId: 1, available: false } })).status()).toBe(401);
  expect((await request.get("/api/cron/sweep")).status()).toBe(401);
  await page.goto("/staff");
  await expect(page).toHaveURL(/\/staff\/login/);

  // Kitchen staff session
  const kitchen = await browser.newContext({ storageState: STAFF.kitchen.state });
  const kr = kitchen.request;
  const origin = { Origin: `http://localhost:${PORT}` };
  const [paid] = await sql<{ id: string }>("select id from orders where status in ('PAID','ACCEPTED','PREPARING') limit 1");
  expect((await kr.get("/api/staff/orders")).status()).toBe(200);
  expect((await kr.post(`/api/staff/orders/${paid.id}`, { headers: origin, data: { action: "cancel", reason: "test" } })).status()).toBe(403);
  expect((await kr.get("/api/staff/admin")).status()).toBe(403);
  expect((await kr.post("/api/staff/admin", { headers: origin, data: { action: "pause", paused: true } })).status()).toBe(403);
  expect((await kr.post("/api/staff/admin", { headers: origin, data: { action: "staff-add", email: "x@y.in", name: "Evil", role: "OWNER", password: "aaaaaaaaaaaaaaaa" } })).status()).toBe(403);
  expect((await kr.post("/api/staff/catalog", { headers: origin, data: { action: "variant-price", variantId: 1, pricePaise: 100 } })).status()).toBe(403);
  // CSRF: cross-site origin refused even with a valid session
  expect((await kr.post(`/api/staff/orders/${paid.id}`, { headers: { Origin: "https://evil.example" }, data: { action: "note", message: "hi there" } })).status()).toBe(403);
  // Kitchen CAN mark items sold out (allowed action)
  expect((await kr.post("/api/staff/catalog", { headers: origin, data: { action: "variant-availability", variantId: 1, available: true } })).status()).toBe(200);
  const kp = await kitchen.newPage(); await kp.goto("/staff");
  await expect(kp.getByRole("tab", { name: "Owner settings" })).toHaveCount(0);
  await expect(kp.getByRole("button", { name: /Cancel & refund/ })).toHaveCount(0);
  await kitchen.close();

  // Owner can
  const owner = await browser.newContext({ storageState: STAFF.owner.state });
  expect((await owner.request.get("/api/staff/admin")).status()).toBe(200);
  await owner.close();
  const audit = await sql<{ n: number }>("select count(*)::int n from audit_log where action like 'catalog.%'");
  expect(audit[0].n).toBeGreaterThan(0);
});

test("Staff: sold-out toggle immediately blocks ordering that item and flags it in carts", async ({ page, browser }) => {
  await addToCartFromDish(page, "/menu/masalas/organic-turmeric-powder", "250 g");
  const owner = await browser.newContext({ storageState: STAFF.owner.state });
  const op = await owner.newPage(); await op.goto("/staff");
  await op.getByRole("tab", { name: "Menu & sold out" }).click();
  const turmeric = op.getByRole("group", { name: "Organic Turmeric Powder" });
  await turmeric.getByRole("button", { name: "Mark whole item sold out" }).click();
  await expect(op.getByRole("status").filter({ hasText: "marked sold out" })).toBeVisible();
  await page.goto("/cart");
  await expect(page.locator(".line.has-issue")).toContainText("sold out");
  await expect(page.getByRole("link", { name: "Fix items to continue" })).toBeVisible();
  await turmeric.getByRole("button", { name: "Put back on sale" }).click();
  await expect(turmeric.getByRole("button", { name: "Mark whole item sold out" })).toBeVisible();
  await page.reload();
  await expect(page.locator(".line.has-issue")).toHaveCount(0);
  await owner.close();
});
