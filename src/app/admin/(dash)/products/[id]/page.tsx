import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProductById } from "@/lib/catalog";
import { CATEGORIES } from "@/lib/pricing";
import { productImageSrc } from "@/components/ProductImage";
import { addVariant, removeProductMedia, saveProduct, uploadProductMedia } from "../../../actions";
import { Card, Flash, PageHead } from "../../ui";
import { VariantTable } from "../VariantTable";

const TEXT_FIELDS: { name: string; label: string; rows: number; hint?: string }[] = [
  { name: "short_description", label: "Short description (cards and search)", rows: 2 },
  { name: "description", label: "Full description", rows: 5 },
  { name: "ingredients", label: "Ingredients", rows: 3, hint: "As printed on the label, in descending order by weight." },
  { name: "nutrition", label: "Nutritional information", rows: 5, hint: "Per 100g: energy, protein, carbohydrate, sugars, fat, saturated fat, sodium, as on the label." },
  { name: "storage", label: "Storage instructions", rows: 2 },
  { name: "shelf_life", label: "Shelf life / best before", rows: 1 },
  { name: "allergens", label: "Allergen information", rows: 2 },
];

export default async function EditProduct({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const p = await getProductById(Number((await params).id));
  if (!p) notFound();
  const field: Record<string, string | null> = {
    short_description: p.shortDescription, description: p.description, ingredients: p.ingredients, nutrition: p.nutrition,
    storage: p.storage, shelf_life: p.shelfLife, allergens: p.allergens,
  };
  const path = `/admin/products/${p.id}`;
  return (
    <>
      <PageHead title={p.name}>
        <Link href={`/products/${p.slug}`} target="_blank" className="btn btn-ghost min-h-10">
          View on store
        </Link>
      </PageHead>
      <Flash searchParams={searchParams} />
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="grid content-start gap-6">
          <Card title="Pack sizes, prices and stock">
            <VariantTable product={p} returnTo={path} />
            <form action={addVariant} className="mt-6 flex flex-wrap items-end gap-3 border-t border-mist pt-5">
              <input type="hidden" name="productId" value={p.id} />
              <div className="field">
                <label htmlFor="size">New pack size</label>
                <input id="size" name="size" placeholder="2kg" className="input min-h-10 w-28" />
              </div>
              <div className="field">
                <label htmlFor="grams">Weight in grams</label>
                <input id="grams" name="grams" inputMode="numeric" placeholder="2000" className="input min-h-10 w-28" />
              </div>
              <button className="btn btn-ghost min-h-10">Add pack size</button>
            </form>
          </Card>

          <Card title="Product details">
            <form action={saveProduct} className="grid gap-4">
              <input type="hidden" name="id" value={p.id} />
              <div className="grid gap-4 sm:grid-cols-[1fr_12rem_6rem]">
                <div className="field">
                  <label htmlFor="name">Name (exactly as on packaging)</label>
                  <input id="name" name="name" defaultValue={p.name} className="input" required />
                </div>
                <div className="field">
                  <label htmlFor="category">Category</label>
                  <select id="category" name="category" defaultValue={p.category} className="input">
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="sort">Order</label>
                  <input id="sort" name="sort" defaultValue={p.sort} inputMode="numeric" className="input" />
                </div>
              </div>
              {TEXT_FIELDS.map((f) => (
                <div key={f.name} className="field">
                  <label htmlFor={f.name}>{f.label}</label>
                  {f.hint && <p className="text-xs text-ink-soft">{f.hint}</p>}
                  <textarea id={f.name} name={f.name} rows={f.rows} defaultValue={field[f.name] ?? ""} className="input" />
                </div>
              ))}
              <label className="flex items-center gap-3 text-sm font-semibold">
                <input type="checkbox" name="active" defaultChecked={p.active} className="h-5 w-5 accent-plum" />
                Show this product on the store
              </label>
              <button className="btn btn-primary justify-self-start">Save details</button>
            </form>
          </Card>
        </div>

        <div className="grid content-start gap-6">
          <Card title="Main product photo">
            <div className="relative aspect-square overflow-hidden rounded-xl bg-lavender-soft">
              <Image src={productImageSrc(p.slug, p.imageId)} alt="" fill sizes="400px" className="object-contain p-4" />
            </div>
            <p className="mt-2 text-xs text-ink-soft">{p.imageId ? "Your uploaded photo." : "Showing the temporary 3D mockup. Upload real packaging photography to replace it."}</p>
            <form action={uploadProductMedia} className="mt-4 grid gap-2">
              <input type="hidden" name="productId" value={p.id} />
              <input type="hidden" name="kind" value="image" />
              <input type="file" name="file" accept="image/webp,image/avif,image/jpeg,image/png" className="text-sm" required aria-label="Main photo file" />
              <button className="btn btn-ghost min-h-10 justify-self-start">Upload photo</button>
            </form>
            {p.imageId && (
              <form action={removeProductMedia} className="mt-2">
                <input type="hidden" name="productId" value={p.id} />
                <input type="hidden" name="kind" value="image" />
                <button className="text-sm text-chilli underline">Remove photo</button>
              </form>
            )}
          </Card>

          <Card title="Gallery">
            {p.gallery.length > 0 && (
              <ul className="mb-4 grid grid-cols-3 gap-2">
                {p.gallery.map((id) => (
                  <li key={id} className="relative">
                    <div className="relative aspect-square overflow-hidden rounded-lg bg-lavender-soft">
                      <Image src={`/api/media/${id}`} alt="" fill sizes="120px" className="object-cover" />
                    </div>
                    <form action={removeProductMedia}>
                      <input type="hidden" name="productId" value={p.id} />
                      <input type="hidden" name="kind" value="gallery" />
                      <input type="hidden" name="mediaId" value={id} />
                      <button className="mt-1 text-xs text-chilli underline">Remove</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <form action={uploadProductMedia} className="grid gap-2">
              <input type="hidden" name="productId" value={p.id} />
              <input type="hidden" name="kind" value="gallery" />
              <input type="file" name="file" accept="image/webp,image/avif,image/jpeg,image/png" className="text-sm" required aria-label="Gallery image file" />
              <button className="btn btn-ghost min-h-10 justify-self-start">Add to gallery</button>
            </form>
          </Card>

          <Card title="3D model">
            <p className="text-sm text-ink-soft">
              {p.modelId ? "A custom model is live in the 360° viewer." : "The 360° viewer uses the temporary mockup jar."} Upload a .glb (under 15MB, Draco or Meshopt compressed, real-world scale, label textures from your packaging files).
            </p>
            <form action={uploadProductMedia} className="mt-4 grid gap-2">
              <input type="hidden" name="productId" value={p.id} />
              <input type="hidden" name="kind" value="model" />
              <input type="file" name="file" accept=".glb,model/gltf-binary" className="text-sm" required aria-label="3D model file" />
              <button className="btn btn-ghost min-h-10 justify-self-start">Upload model</button>
            </form>
            {p.modelId && (
              <form action={removeProductMedia} className="mt-2">
                <input type="hidden" name="productId" value={p.id} />
                <input type="hidden" name="kind" value="model" />
                <button className="text-sm text-chilli underline">Remove model</button>
              </form>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
