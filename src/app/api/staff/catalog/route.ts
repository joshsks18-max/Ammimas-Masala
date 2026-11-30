import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { handler, json, readJson, sameOrigin } from "@/lib/http";
import { requireStaff } from "@/lib/auth";
import { loadCatalog } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export const GET = handler(async () => {
  await requireStaff(["OWNER", "KITCHEN"]);
  const { products } = await loadCatalog();
  return json({ products: products.map((p) => ({ id: p.id, name: p.name, isAvailable: p.isAvailable, variants: p.variants })) });
});

const body = z.discriminatedUnion("action", [
  // Kitchen + owner: mark sold out / back in stock
  z.object({ action: z.literal("product-availability"), productId: z.number().int(), available: z.boolean() }),
  z.object({ action: z.literal("variant-availability"), variantId: z.number().int(), available: z.boolean() }),
  // Owner only: stock counts and prices
  z.object({ action: z.literal("variant-stock"), variantId: z.number().int(), stock: z.number().int().min(0).max(100000).nullable() }),
  z.object({ action: z.literal("variant-price"), variantId: z.number().int(), pricePaise: z.number().int().min(100).max(10_000_000) }),
]);

export const POST = handler(async (req: Request) => {
  if (!sameOrigin(req)) return json({ error: "Invalid origin" }, 403);
  const b = body.parse(await readJson(req));
  const ownerOnly = b.action === "variant-stock" || b.action === "variant-price";
  const s = await requireStaff(ownerOnly ? ["OWNER"] : ["OWNER", "KITCHEN"]);
  await db.transaction(async (tx) => {
    if (b.action === "product-availability") await tx.update(schema.products).set({ isAvailable: b.available }).where(eq(schema.products.id, b.productId));
    if (b.action === "variant-availability") await tx.update(schema.variants).set({ isAvailable: b.available }).where(eq(schema.variants.id, b.variantId));
    if (b.action === "variant-stock") await tx.update(schema.variants).set({ stock: b.stock }).where(eq(schema.variants.id, b.variantId));
    if (b.action === "variant-price") await tx.update(schema.variants).set({ pricePaise: b.pricePaise }).where(eq(schema.variants.id, b.variantId));
    await tx.insert(schema.auditLog).values({ userId: s.user.id, action: `catalog.${b.action}`, details: b });
  });
  revalidatePath("/", "layout");
  return json({ ok: true });
});
