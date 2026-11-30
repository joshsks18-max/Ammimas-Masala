/**
 * Database schema — PostgreSQL via Drizzle ORM.
 * All money values are integer paise (₹1 = 100 paise). Currency is always INR.
 */
import {
  pgTable, pgEnum, text, integer, boolean, timestamp, jsonb, uuid, serial,
  uniqueIndex, index, primaryKey, date,
} from "drizzle-orm/pg-core";

export const orderStatus = pgEnum("order_status", [
  "PENDING_PAYMENT", // created, stock reserved, awaiting provider confirmation
  "PAID",            // payment verified — released to the kitchen
  "ACCEPTED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "OUT_FOR_DELIVERY",
  "COMPLETED",
  "CANCELLED",       // cancelled before payment, or by owner (with refund)
  "EXPIRED",         // payment never arrived, reservation released
  "REFUND_PENDING",  // paid but cannot be fulfilled (e.g. stock gone) — never sent to kitchen
  "REFUNDED",
]);
export const fulfillmentType = pgEnum("fulfillment_type", ["PICKUP", "DELIVERY"]);
export const staffRole = pgEnum("staff_role", ["OWNER", "KITCHEN"]);

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  sort: integer("sort").notNull().default(0),
});

export type Allergens = {
  /** null = merchant has not declared. [] = declared none. */
  contains: string[] | null;
  mayContain: string[] | null;
};

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  categoryId: integer("category_id").notNull().references(() => categories.id),
  name: text("name").notNull(),
  tagline: text("tagline").notNull().default(""),
  description: text("description").notNull(),
  image: text("image").notNull(),
  imageAlt: text("image_alt").notNull(),
  /** null = ingredients not yet supplied by merchant */
  ingredients: text("ingredients"),
  allergens: jsonb("allergens").$type<Allergens>().notNull().default({ contains: null, mayContain: null }),
  storage: text("storage"),
  bestWith: text("best_with"),
  isSignature: boolean("is_signature").notNull().default(false),
  /** Staff "sold out" toggle for the whole product */
  isAvailable: boolean("is_available").notNull().default(true),
  taxRateBps: integer("tax_rate_bps").notNull().default(500), // 5.00% GST
  hsnCode: text("hsn_code"),
  sort: integer("sort").notNull().default(0),
  /** "sample" until the owner approves price/ingredients/allergen copy */
  approval: text("approval").notNull().default("sample"),
});

export const variants = pgTable("variants", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  grams: integer("grams").notNull(),
  bonusGrams: integer("bonus_grams").notNull().default(0),
  pricePaise: integer("price_paise").notNull(),
  /** null = not stock-tracked. Decremented when a checkout reserves units. */
  stock: integer("stock"),
  isAvailable: boolean("is_available").notNull().default(true),
  sort: integer("sort").notNull().default(0),
}, (t) => [index("variants_product_idx").on(t.productId)]);

export const modifierGroups = pgTable("modifier_groups", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  minSelect: integer("min_select").notNull().default(0),
  maxSelect: integer("max_select").notNull().default(1),
  sort: integer("sort").notNull().default(0),
});

export const modifierOptions = pgTable("modifier_options", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").notNull().references(() => modifierGroups.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  pricePaise: integer("price_paise").notNull().default(0),
  isDefault: boolean("is_default").notNull().default(false),
  isAvailable: boolean("is_available").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

export const productModifierGroups = pgTable("product_modifier_groups", {
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  groupId: integer("group_id").notNull().references(() => modifierGroups.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.productId, t.groupId] })]);

/** Single-row JSON settings document (see src/lib/settings.ts for the shape). */
export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  data: jsonb("data").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const closures = pgTable("closures", {
  id: serial("id").primaryKey(),
  day: date("day").notNull().unique(), // IST calendar date
  reason: text("reason").notNull(),
  /** true = no new orders at all that day; false = pickup closed, delivery orders still accepted */
  blockAllOrders: boolean("block_all_orders").notNull().default(false),
});

export type AddressSnapshot = {
  line1: string; line2?: string; city: string; state: string; pincode: string; landmark?: string;
};
export type ModifierSnapshot = { group: string; label: string; pricePaise: number };

export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  ref: text("ref").notNull().unique(), // human-friendly, e.g. AM-7K3QX9
  status: orderStatus("status").notNull().default("PENDING_PAYMENT"),
  fulfillment: fulfillmentType("fulfillment").notNull(),
  customerName: text("customer_name").notNull(),
  customerPhone: text("customer_phone").notNull(),
  customerEmail: text("customer_email").notNull(),
  address: jsonb("address").$type<AddressSnapshot | null>(),
  deliveryZone: text("delivery_zone"),
  pickupSlotStart: timestamp("pickup_slot_start", { withTimezone: true }),
  promisedAt: timestamp("promised_at", { withTimezone: true }),
  promisedLabel: text("promised_label"),
  estimatedAt: timestamp("estimated_at", { withTimezone: true }),
  notes: text("notes"),
  subtotalPaise: integer("subtotal_paise").notNull(),
  taxPaise: integer("tax_paise").notNull(),
  taxMode: text("tax_mode").notNull(),
  deliveryFeePaise: integer("delivery_fee_paise").notNull(),
  totalPaise: integer("total_paise").notNull(),
  currency: text("currency").notNull().default("INR"),
  trackingNonce: text("tracking_nonce").notNull(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  requestHash: text("request_hash").notNull(),
  paymentProvider: text("payment_provider").notNull(),
  providerOrderId: text("provider_order_id").unique(),
  reservationExpiresAt: timestamp("reservation_expires_at", { withTimezone: true }).notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  kitchenReleasedAt: timestamp("kitchen_released_at", { withTimezone: true }),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("orders_status_idx").on(t.status, t.createdAt)]);

export const orderItems = pgTable("order_items", {
  id: serial("id").primaryKey(),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  productId: integer("product_id").notNull().references(() => products.id),
  variantId: integer("variant_id").notNull().references(() => variants.id),
  productName: text("product_name").notNull(),
  variantLabel: text("variant_label").notNull(),
  unitPricePaise: integer("unit_price_paise").notNull(), // variant + modifiers, per unit
  modifiers: jsonb("modifiers").$type<ModifierSnapshot[]>().notNull(),
  quantity: integer("quantity").notNull(),
  lineTotalPaise: integer("line_total_paise").notNull(),
  taxRateBps: integer("tax_rate_bps").notNull(),
  taxPaise: integer("tax_paise").notNull(),
}, (t) => [index("order_items_order_idx").on(t.orderId)]);

export const stockReservations = pgTable("stock_reservations", {
  id: serial("id").primaryKey(),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  variantId: integer("variant_id").notNull().references(() => variants.id),
  quantity: integer("quantity").notNull(),
  state: text("state").notNull().default("active"), // active | consumed | released
}, (t) => [index("reservations_order_idx").on(t.orderId)]);

export const orderEvents = pgTable("order_events", {
  id: serial("id").primaryKey(),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  type: text("type").notNull(), // status | eta | note | payment | customer_issue | notification
  status: orderStatus("status"),
  message: text("message").notNull(),
  actor: text("actor").notNull(), // system | provider | customer | staff:<name>
  visibleToCustomer: boolean("visible_to_customer").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("order_events_order_idx").on(t.orderId, t.createdAt)]);

/** Payment attempts. Never stores card numbers, CVV, UPI PINs or similar. */
export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  providerOrderId: text("provider_order_id").notNull(),
  providerPaymentId: text("provider_payment_id").unique(),
  status: text("status").notNull(), // created | authorized | captured | failed | refunded
  amountPaise: integer("amount_paise").notNull(),
  currency: text("currency").notNull(),
  method: text("method"),
  errorCode: text("error_code"),
  errorDescription: text("error_description"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("payments_order_idx").on(t.orderId)]);

/** Every signed provider notification, deduplicated by provider event id. */
export const paymentEvents = pgTable("payment_events", {
  id: serial("id").primaryKey(),
  provider: text("provider").notNull(),
  eventId: text("event_id").notNull(),
  type: text("type").notNull(),
  providerOrderId: text("provider_order_id"),
  providerPaymentId: text("provider_payment_id"),
  amountPaise: integer("amount_paise"),
  outcome: text("outcome"),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("payment_events_provider_event_uq").on(t.provider, t.eventId)]);

export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  orderId: uuid("order_id").references(() => orders.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // receipt | status_update | alert
  dedupeKey: text("dedupe_key").notNull().unique(),
  toEmail: text("to_email").notNull(),
  subject: text("subject").notNull(),
  bodyText: text("body_text").notNull(),
  bodyHtml: text("body_html").notNull(),
  status: text("status").notNull().default("pending"), // pending | sent | dead
  attempts: integer("attempts").notNull().default(0),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
  lastError: text("last_error"),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("notifications_due_idx").on(t.status, t.nextAttemptAt)]);

export const alerts = pgTable("alerts", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull(),
  severity: text("severity").notNull(), // critical | warning
  dedupeKey: text("dedupe_key").notNull().unique(),
  message: text("message").notNull(),
  orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
});

export const staffUsers = pgTable("staff_users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  role: staffRole("role").notNull(),
  passwordHash: text("password_hash").notNull(),
  totpSecretEnc: text("totp_secret_enc"), // AES-256-GCM encrypted
  mfaEnabled: boolean("mfa_enabled").notNull().default(false),
  active: boolean("active").notNull().default(true),
  failedLogins: integer("failed_logins").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  lastTotpStep: integer("last_totp_step"), // prevents TOTP code replay
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: serial("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  userId: integer("user_id").notNull().references(() => staffUsers.id, { onDelete: "cascade" }),
  mfaVerified: boolean("mfa_verified").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => staffUsers.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  target: text("target"),
  details: jsonb("details"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  count: integer("count").notNull(),
});

/** Only used by the development/test MOCK payment gateway (disabled in production). */
export const mockGatewayPayments = pgTable("mock_gateway_payments", {
  id: text("id").primaryKey(),
  providerOrderId: text("provider_order_id").notNull(),
  status: text("status").notNull(),
  amountPaise: integer("amount_paise").notNull(),
  method: text("method").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const mockGatewayOrders = pgTable("mock_gateway_orders", {
  id: text("id").primaryKey(),
  receipt: text("receipt").notNull(),
  amountPaise: integer("amount_paise").notNull(),
  currency: text("currency").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
