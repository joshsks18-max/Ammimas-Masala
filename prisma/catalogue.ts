// Imports data/catalogue.json (confirmed 500 g / 1 kg retail table) into the store database.
// Idempotent. Stable ids. Existing price edits are kept unless `prices: true`.
// Packs that are no longer in the catalogue (e.g. the old 250 g packs) are deactivated, never deleted,
// so past orders keep their references.
import type { PrismaClient } from "@prisma/client";
import catalogue from "../data/catalogue.json" with { type: "json" };

export const ALLERGENS = ["Milk", "Gluten (wheat, e.g. in asafoetida)", "Mustard", "Peanuts", "Tree nuts", "Sesame", "Soy", "Sulphites"];
const IMG_CREDIT = "Illustrative scene (AI-rendered or drawn), not a photo of the actual pack. Replace or approve against the real pack and label before public sale.";

export async function applyCatalogue(db: PrismaClient, opts: { prices: boolean; content: boolean }) {
  const report: string[] = [];
  for (const c of catalogue.categories) {
    const { id, ...rest } = c;
    await db.category.upsert({ where: { slug: c.slug }, update: opts.content ? rest : {}, create: { id, ...rest } });
  }
  const catIds = Object.fromEntries((await db.category.findMany()).map((c) => [c.slug, c.id]));

  for (const p of catalogue.products) {
    const data = {
      name: p.name, categoryId: catIds[p.category], badge: null, shortDesc: p.shortDesc,
      // Long description, usage tips and ingredients stay empty until seller-approved label records are imported.
      description: p.shortDesc, uses: null, ingredients: null, allergenNote: null,
      imagePath: p.image, imageAlt: p.imageAlt, imageCredit: IMG_CREDIT, isSignature: false, sortOrder: p.sortOrder,
    };
    const prod = await db.product.upsert({ where: { slug: p.slug }, update: opts.content ? data : { categoryId: data.categoryId }, create: { id: p.id, slug: p.slug, taxRateBps: 500, ...data } });
    const keep = new Set<string>();
    for (const [j, v] of p.packs.entries()) {
      keep.add(v.id);
      const existing = await db.productVariant.findUnique({ where: { productId_key: { productId: prod.id, key: v.key } } });
      if (!existing) {
        await db.productVariant.create({ data: { id: v.id, productId: prod.id, key: v.key, label: v.label, pricePaise: v.pricePaise, bonusGrams: 0, weightGrams: v.grams, sortOrder: j } });
        report.push(`created ${v.id} at ${v.pricePaise} paise`);
      } else {
        keep.add(existing.id);
        await db.productVariant.update({
          where: { id: existing.id },
          data: { label: v.label, bonusGrams: 0, weightGrams: v.grams, sortOrder: j, active: true, ...(opts.prices ? { pricePaise: v.pricePaise } : {}) },
        });
        if (existing.pricePaise !== v.pricePaise) report.push(`${v.id}: database ${existing.pricePaise} vs catalogue ${v.pricePaise}${opts.prices ? " (updated)" : " (kept database value)"}`);
      }
    }
    const old = await db.productVariant.updateMany({ where: { productId: prod.id, id: { notIn: [...keep] }, active: true }, data: { active: false } });
    if (old.count) report.push(`${p.slug}: deactivated ${old.count} pack(s) not in the catalogue`);

    for (const a of ALLERGENS) {
      const status = (p as { allergensContain?: string[] }).allergensContain?.includes(a) ? "CONTAINS" : "UNKNOWN";
      await db.productAllergen.upsert({ where: { productId_allergen: { productId: prod.id, allergen: a } }, update: {}, create: { productId: prod.id, allergen: a, status } });
    }

    // Add-ons: only the personal message card (free) and gift wrap (hidden until priced). Older invented add-ons are removed;
    // past orders keep a snapshot of whatever they bought, so nothing historical is lost.
    await db.modifierGroup.deleteMany({ where: { productId: prod.id, name: { notIn: ["Gift wrap", "Personal message"] } } });
    const groups: [string, string, number, boolean][] = [
      ["Gift wrap", "Gift wrap", catalogue.addOns.giftWrap.pricePaise ?? 0, catalogue.addOns.giftWrap.active],
      ["Personal message", "Handwritten message card", catalogue.addOns.personalMessage.pricePaise, catalogue.addOns.personalMessage.active],
    ];
    for (const [gi, [gname, oname, price, active]] of groups.entries()) {
      const gid = `g_${p.slug}_${gname === "Gift wrap" ? "wrap" : "note"}`;
      await db.modifierGroup.upsert({ where: { id: gid }, update: { sortOrder: gi }, create: { id: gid, productId: prod.id, name: gname, minSelect: 0, maxSelect: 1, sortOrder: gi } });
      const oid = `${gid}_0`;
      await db.modifierOption.upsert({ where: { id: oid }, update: opts.content ? { name: oname } : {}, create: { id: oid, groupId: gid, name: oname, priceDeltaPaise: price, isDefault: false, active, sortOrder: 0 } });
    }
  }
  const slugs = catalogue.products.map((p) => p.slug);
  const gone = await db.product.updateMany({ where: { slug: { notIn: slugs }, active: true }, data: { active: false } });
  if (gone.count) report.push(`deactivated ${gone.count} product(s) not in the catalogue`);
  await db.category.deleteMany({ where: { products: { none: {} } } });
  return report;
}
