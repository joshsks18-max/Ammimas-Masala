import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { checkoutSchema, createCheckout } from "@/lib/orders/checkout";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { handleError, readJson, sameOrigin } from "@/lib/http";

export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) return NextResponse.json({ error: "Bad origin" }, { status: 403 });
    await rateLimit("checkout", clientIp(req.headers), 15, 600);
    const parsed = checkoutSchema.safeParse(await readJson(req));
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
      return NextResponse.json({ ok: false, code: "VALIDATION", message: "Please check the highlighted fields.", fieldErrors }, { status: 422 });
    }
    const r = await createCheckout(parsed.data);
    // Stock changed (reserved, or found sold out): refresh the affected product pages' availability.
    if (r.ok || r.code === "CART_PROBLEM") {
      const slugs = await db.product.findMany({ where: { variants: { some: { id: { in: parsed.data.cart.map((l) => l.variantId) } } } }, select: { slug: true } });
      for (const s of slugs) revalidatePath(`/products/${s.slug}`);
      revalidatePath("/shop", "layout");
    }
    return NextResponse.json(r, { status: r.ok ? 200 : r.code === "CART_PROBLEM" ? 409 : r.code === "PAYMENT_UNAVAILABLE" ? 503 : 422 });
  } catch (e) {
    return handleError(e);
  }
}
