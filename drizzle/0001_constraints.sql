-- Custom SQL migration file, put your code below! ---- Hard guarantees the application also enforces in code.
ALTER TABLE "variants" ADD CONSTRAINT "variants_stock_nonneg" CHECK ("stock" IS NULL OR "stock" >= 0);--> statement-breakpoint
ALTER TABLE "variants" ADD CONSTRAINT "variants_price_pos" CHECK ("price_paise" > 0);--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_qty_pos" CHECK ("quantity" > 0 AND "quantity" <= 50);--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_total_pos" CHECK ("total_paise" > 0);--> statement-breakpoint
-- At most one captured payment may be linked to a kitchen order per provider payment id (enforced by unique), and
-- a notification of a given kind is created once per order (dedupe_key unique).
CREATE INDEX IF NOT EXISTS "orders_pending_idx" ON "orders" ("reservation_expires_at") WHERE "status" = 'PENDING_PAYMENT';
