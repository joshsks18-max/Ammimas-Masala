import { execSync } from "node:child_process";
import { sql, eq, and } from "drizzle-orm";
import { db, schema } from "@/db";
import type { CheckoutInput } from "@/lib/checkout-schema";
import { randomBytes } from "node:crypto";

export async function resetDb() {
  await db.execute(sql`TRUNCATE orders, order_items, order_events, payments, payment_events, notifications, alerts, stock_reservations,
    staff_users, sessions, audit_log, rate_limits, mock_gateway_orders, mock_gateway_payments, closures,
    product_modifier_groups, modifier_options, modifier_groups, variants, products, categories, settings RESTART IDENTITY CASCADE`);
  execSync("npx tsx src/db/seed.ts", {
    env: { ...process.env, SEED_OWNER_PASSWORD: "Owner-pass-2026!", SEED_KITCHEN_PASSWORD: "Kitchen-pass-2026!" },
    stdio: "ignore",
  });
}

export async function variantOf(slug: string, label: string) {
  const p = await db.query.products.findFirst({ where: eq(schema.products.slug, slug) });
  const v = await db.query.variants.findFirst({ where: and(eq(schema.variants.productId, p!.id), eq(schema.variants.label, label)) });
  return { product: p!, variant: v! };
}

export async function defaultOptionIds(productId: number) {
  const links = await db.select().from(schema.productModifierGroups).where(eq(schema.productModifierGroups.productId, productId));
  const ids: number[] = [];
  for (const l of links) {
    const g = await db.query.modifierGroups.findFirst({ where: eq(schema.modifierGroups.id, l.groupId) });
    if (g!.minSelect > 0) {
      const o = await db.query.modifierOptions.findFirst({ where: and(eq(schema.modifierOptions.groupId, g!.id), eq(schema.modifierOptions.isDefault, true)) });
      ids.push(o!.id);
    }
  }
  return ids;
}

export function checkoutInput(lines: CheckoutInput["lines"], expectedTotalPaise: number, over: Partial<CheckoutInput> = {}): CheckoutInput {
  return {
    idempotencyKey: randomBytes(12).toString("hex"),
    lines, fulfillment: "DELIVERY",
    customer: { name: "Test Customer", phone: "9876543210", email: "customer@example.com" },
    address: { line1: "12 Test Street, Mylapore", city: "Chennai", pincode: "600004" },
    expectedTotalPaise, ...over,
  };
}
