import { NextResponse } from "next/server";
import { z } from "zod";
import { q } from "@/lib/db";
import { rateLimit } from "@/lib/ratelimit";
import { saveUpload } from "@/lib/media";
import type { OrderItem } from "@/lib/orders";

const Fields = z.object({
  productId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2, "Enter your name.").max(60),
  rating: z.coerce.number().int().min(1, "Choose a star rating.").max(5),
  title: z.string().trim().max(100).optional().default(""),
  body: z.string().trim().min(15, "Write at least 15 characters about the product.").max(2000),
  orderId: z.string().trim().max(30).optional().default(""),
  phone: z.string().trim().max(10).optional().default(""),
  photoConsent: z.literal("on").optional(),
  website: z.string().max(0).optional(),
});

export async function POST(req: Request) {
  if (!(await rateLimit("review", 5, 3600))) return NextResponse.json({ error: "You've submitted several reviews already. Try again later." }, { status: 429 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
  const parsed = Fields.safeParse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return NextResponse.json({ error: "Check the highlighted fields.", fieldErrors }, { status: 400 });
  }
  const f = parsed.data;
  const [product] = await q("SELECT id FROM products WHERE id = $1 AND active", [f.productId]);
  if (!product) return NextResponse.json({ error: "Product not found." }, { status: 404 });

  // Verified purchase: the order ID + mobile number must match a paid/COD order containing this product.
  let verified = false;
  if (f.orderId && f.phone) {
    const [o] = await q<{ items: OrderItem[] }>(
      "SELECT items FROM orders WHERE id = $1 AND phone = $2 AND payment_status IN ('paid','cod') AND status <> 'cancelled'",
      [f.orderId.toUpperCase(), f.phone],
    );
    verified = Boolean(o?.items.some((i) => i.productId === f.productId));
  }

  let photoId: string | null = null;
  const photo = form.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (!f.photoConsent) return NextResponse.json({ error: "Tick the consent box to share your photo, or remove it." }, { status: 400 });
    try {
      photoId = await saveUpload(photo, "image");
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message, fieldErrors: { photo: (e as Error).message } }, { status: 400 });
    }
  }

  await q(
    `INSERT INTO reviews (product_id, name, rating, title, body, photo_id, photo_consent, order_id, verified)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [f.productId, f.name, f.rating, f.title || null, f.body, photoId, Boolean(f.photoConsent), f.orderId || null, verified],
  );
  return NextResponse.json({ ok: true, verified });
}
