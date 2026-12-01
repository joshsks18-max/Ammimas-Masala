import { notFound } from "next/navigation";
import { getProduct } from "@/lib/catalog";
import { MockupCapture } from "./MockupCapture";

export const dynamic = "force-dynamic";

/**
 * Development-only: renders a product's jar for `npm run mockups`.
 * ?mode=studio → jar on transparent (homepage fallback); ?mode=poster → spice-explosion product render.
 */
export default async function MockupPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ mode?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const p = await getProduct((await params).slug);
  if (!p) notFound();
  const mode = (await searchParams).mode === "poster" ? "poster" : "studio";
  return <MockupCapture slug={p.slug} name={p.name} mode={mode} />;
}
