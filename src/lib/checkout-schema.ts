import { z } from "zod";

export const cartLineSchema = z.object({
  productId: z.number().int().positive(),
  variantId: z.number().int().positive(),
  optionIds: z.array(z.number().int().positive()).max(20),
  quantity: z.number().int().min(1).max(20),
});

const text = (min: number, max: number) => z.string().trim().min(min).max(max).refine((s) => !/[<>]/.test(s), "Please avoid < and > characters.");

export const addressSchema = z.object({
  line1: text(5, 160),
  line2: text(0, 160).optional(),
  landmark: text(0, 120).optional(),
  city: text(2, 80),
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a valid 6-digit PIN code."),
});

export const customerSchema = z.object({
  name: text(2, 80),
  phone: z.string().trim().transform((s) => s.replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=[6-9]\d{9}$)/, ""))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number.")),
  email: z.string().trim().toLowerCase().max(160).pipe(z.email("Enter a valid email address.")),
});

export const quoteSchema = z.object({
  lines: z.array(cartLineSchema).min(1).max(30),
  fulfillment: z.enum(["PICKUP", "DELIVERY"]),
  pincode: z.string().trim().max(10).optional(),
});

export const checkoutSchema = z.object({
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{16,80}$/),
  lines: z.array(cartLineSchema).min(1).max(30),
  fulfillment: z.enum(["PICKUP", "DELIVERY"]),
  customer: customerSchema,
  address: addressSchema.optional(),
  pickupSlot: z.iso.datetime().optional(),
  notes: text(0, 500).optional(),
  /** The total the customer saw; if the server total differs, checkout stops and shows the new total. */
  expectedTotalPaise: z.number().int().positive(),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;
