import Link from "next/link";
import Image from "next/image";
import { listProducts } from "@/lib/catalog";
import { categoryLabel } from "@/lib/pricing";
import { productImageSrc } from "@/components/ProductImage";
import { Card, Flash, PageHead } from "../ui";
import { VariantTable } from "./VariantTable";

export default async function AdminProducts({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const products = await listProducts({ includeInactive: true });
  return (
    <>
      <PageHead title="Products & stock" />
      <Flash searchParams={searchParams} />
      <div className="grid gap-6">
        {products.map((p) => (
          <Card key={p.id}>
            <div className="mb-4 flex flex-wrap items-center gap-4">
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-lavender-soft">
                <Image src={productImageSrc(p.slug, p.imageId)} alt="" fill sizes="64px" className="object-contain" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  {p.name} {!p.active && <span className="ml-2 rounded-full bg-mauve/20 px-2 text-xs">Hidden</span>}
                </p>
                <p className="text-sm text-ink-soft">{categoryLabel(p.category)}</p>
              </div>
              <Link href={`/admin/products/${p.id}`} className="btn btn-ghost min-h-10">
                Edit details, images and 3D
              </Link>
            </div>
            <VariantTable product={p} returnTo="/admin/products" />
          </Card>
        ))}
      </div>
    </>
  );
}
