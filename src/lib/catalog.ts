import "server-only";
import { q } from "./db";

export type Variant = {
  id: number;
  size: string;
  grams: number;
  pricePaise: number | null;
  mrpPaise: number | null;
  stock: number;
  lowStockAt: number;
  sku: string | null;
  active: boolean;
};

export type Product = {
  id: number;
  slug: string;
  name: string;
  category: string;
  shortDescription: string;
  description: string;
  ingredients: string | null;
  nutrition: string | null;
  storage: string | null;
  shelfLife: string | null;
  allergens: string | null;
  imageId: string | null;
  gallery: string[];
  modelId: string | null;
  active: boolean;
  sort: number;
  variants: Variant[];
  rating: { average: number; count: number };
};

type ProductRow = {
  id: number; slug: string; name: string; category: string; short_description: string; description: string;
  ingredients: string | null; nutrition: string | null; storage: string | null; shelf_life: string | null;
  allergens: string | null; image_id: string | null; gallery: string[]; model_id: string | null; active: boolean; sort: number;
};
type VariantRow = {
  id: number; product_id: number; size: string; grams: number; price_paise: number | null; mrp_paise: number | null;
  stock: number; low_stock_at: number; sku: string | null; active: boolean;
};

function mapVariant(v: VariantRow): Variant {
  return {
    id: v.id, size: v.size, grams: v.grams, pricePaise: v.price_paise, mrpPaise: v.mrp_paise,
    stock: v.stock, lowStockAt: v.low_stock_at, sku: v.sku, active: v.active,
  };
}

async function hydrate(rows: ProductRow[]): Promise<Product[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const variants = await q<VariantRow>(
    "SELECT * FROM variants WHERE product_id = ANY($1::int[]) ORDER BY grams",
    [ids],
  );
  const ratings = await q<{ product_id: number; avg: number; n: number }>(
    `SELECT product_id, avg(rating)::float AS avg, count(*)::int AS n FROM reviews
     WHERE status = 'approved' AND product_id = ANY($1::int[]) GROUP BY product_id`,
    [ids],
  );
  return rows.map((r) => {
    const rt = ratings.find((x) => x.product_id === r.id);
    return {
      id: r.id, slug: r.slug, name: r.name, category: r.category, shortDescription: r.short_description,
      description: r.description, ingredients: r.ingredients, nutrition: r.nutrition, storage: r.storage,
      shelfLife: r.shelf_life, allergens: r.allergens, imageId: r.image_id, gallery: r.gallery ?? [],
      modelId: r.model_id, active: r.active, sort: r.sort,
      variants: variants.filter((v) => v.product_id === r.id).map(mapVariant),
      rating: { average: rt?.avg ?? 0, count: rt?.n ?? 0 },
    };
  });
}

export async function listProducts(opts: { includeInactive?: boolean } = {}) {
  const rows = await q<ProductRow>(
    `SELECT * FROM products ${opts.includeInactive ? "" : "WHERE active"} ORDER BY sort, id`,
  );
  return hydrate(rows);
}

export async function getProduct(slug: string) {
  const rows = await q<ProductRow>("SELECT * FROM products WHERE slug = $1 AND active", [slug]);
  return (await hydrate(rows))[0] ?? null;
}

export async function getProductById(id: number) {
  const rows = await q<ProductRow>("SELECT * FROM products WHERE id = $1", [id]);
  return (await hydrate(rows))[0] ?? null;
}

export type PublicReview = {
  id: number; productId: number; productName: string; productSlug: string; name: string; rating: number;
  title: string | null; body: string; photoId: string | null; verified: boolean; createdAt: string;
};

export async function listApprovedReviews(productId?: number, limit = 12): Promise<PublicReview[]> {
  const rows = await q<Record<string, unknown>>(
    `SELECT r.*, p.name AS product_name, p.slug AS product_slug FROM reviews r JOIN products p ON p.id = r.product_id
     WHERE r.status = 'approved' ${productId ? "AND r.product_id = $2" : ""}
     ORDER BY r.created_at DESC LIMIT $1`,
    productId ? [limit, productId] : [limit],
  );
  return rows.map((r) => ({
    id: r.id as number, productId: r.product_id as number, productName: r.product_name as string,
    productSlug: r.product_slug as string, name: r.name as string, rating: r.rating as number,
    title: (r.title as string) ?? null, body: r.body as string,
    photoId: r.photo_consent ? ((r.photo_id as string) ?? null) : null,
    verified: r.verified as boolean, createdAt: new Date(r.created_at as string).toISOString(),
  }));
}

/** Serialisable shape sent to client components. */
export type ProductCardData = Pick<Product, "id" | "slug" | "name" | "category" | "shortDescription" | "imageId" | "rating"> & {
  variants: Pick<Variant, "id" | "size" | "grams" | "pricePaise" | "mrpPaise" | "stock">[];
};

export function toCard(p: Product): ProductCardData {
  return {
    id: p.id, slug: p.slug, name: p.name, category: p.category, shortDescription: p.shortDescription,
    imageId: p.imageId, rating: p.rating,
    variants: p.variants.filter((v) => v.active).map((v) => ({
      id: v.id, size: v.size, grams: v.grams, pricePaise: v.pricePaise, mrpPaise: v.mrpPaise, stock: v.stock,
    })),
  };
}
