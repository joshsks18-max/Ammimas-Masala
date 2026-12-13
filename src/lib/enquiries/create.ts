import { z } from "zod";
import { db } from "@/lib/db";

const phone = z.string().trim().transform((s) => s.replace(/[\s-]/g, "").replace(/^(\+91|0)/, "")).pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number"));
export const enquirySchema = z
  .object({
    kind: z.enum(["GIFTING", "CORPORATE", "WHOLESALE", "RESTOCK"]),
    name: z.string().trim().min(2, "Enter your name").max(80),
    phone: z.union([phone, z.literal("").transform(() => undefined)]).optional(),
    email: z.union([z.string().trim().toLowerCase().email("Enter a valid email").max(120), z.literal("").transform(() => undefined)]).optional(),
    business: z.string().trim().max(120).optional(),
    city: z.string().trim().max(80).optional(),
    message: z.string().trim().max(1500).optional(),
    productSlug: z.string().max(80).optional(),
    variantKey: z.string().max(20).optional(),
    consentToContact: z.literal(true, { message: "Tick the box so we can contact you about this request" }),
  })
  .refine((v) => v.phone || v.email, { message: "Give a phone number or an email so we can reply", path: ["phone"] })
  .refine((v) => v.kind !== "RESTOCK" || v.productSlug, { message: "Choose a product", path: ["productSlug"] })
  .refine((v) => v.kind === "RESTOCK" || (v.message && v.message.length >= 5), { message: "Tell us what you need", path: ["message"] });

export type EnquiryInput = z.input<typeof enquirySchema>;

export async function createEnquiry(raw: unknown) {
  const parsed = enquirySchema.safeParse(raw);
  if (!parsed.success) return { ok: false as const, field: String(parsed.error.issues[0].path[0] ?? ""), error: parsed.error.issues[0].message };
  const { productSlug, ...d } = parsed.data;
  let productId: string | null = null;
  if (productSlug) {
    const p = await db.product.findFirst({ where: { slug: productSlug, active: true }, select: { id: true } });
    if (!p) return { ok: false as const, field: "productSlug", error: "That product isn't available" };
    productId = p.id;
  }
  // A repeat restock request for the same product and contact is not stored twice.
  if (d.kind === "RESTOCK") {
    const dupe = await db.enquiry.findFirst({ where: { kind: "RESTOCK", productId, variantKey: d.variantKey ?? null, handledAt: null, OR: [d.phone ? { phone: d.phone } : {}, d.email ? { email: d.email } : {}].filter((o) => Object.keys(o).length) } });
    if (dupe) return { ok: true as const, id: dupe.id, duplicate: true };
  }
  const e = await db.enquiry.create({ data: { ...d, phone: d.phone ?? null, email: d.email ?? null, productId, variantKey: d.variantKey ?? null } });
  return { ok: true as const, id: e.id, duplicate: false };
}
