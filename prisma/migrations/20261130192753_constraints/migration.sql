-- Database-level guards that hold even if application code has a bug.
ALTER TABLE "ProductVariant" ADD CONSTRAINT "stock_non_negative" CHECK ("stockQty" IS NULL OR "stockQty" >= 0);
ALTER TABLE "ProductVariant" ADD CONSTRAINT "price_positive" CHECK ("pricePaise" > 0);
ALTER TABLE "Order" ADD CONSTRAINT "order_total_consistent" CHECK ("totalPaise" = "subtotalPaise" + "deliveryFeePaise" AND "totalPaise" > 0);
ALTER TABLE "Order" ADD CONSTRAINT "order_currency_inr" CHECK ("currency" = 'INR');
ALTER TABLE "OrderItem" ADD CONSTRAINT "item_qty_range" CHECK ("quantity" BETWEEN 1 AND 20);
ALTER TABLE "OrderItem" ADD CONSTRAINT "item_line_total" CHECK ("lineTotalPaise" = "unitPricePaise" * "quantity");
-- One captured payment per order at most.
CREATE UNIQUE INDEX "one_captured_payment_per_order" ON "Payment" ("orderId") WHERE status = 'CAPTURED';
