import { loadCatalog } from "@/lib/catalog";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Live availability for the cart (so items that sell out while in the cart are flagged immediately). */
export async function GET() {
  const { products } = await loadCatalog();
  return json({
    variants: products.flatMap((p) => p.variants.map((v) => ({
      productId: p.id, variantId: v.id, available: p.isAvailable && v.isAvailable && v.stock !== 0, stock: v.stock, pricePaise: v.pricePaise,
    }))),
  });
}
