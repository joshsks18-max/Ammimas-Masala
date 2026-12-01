import { notFound } from "next/navigation";
import { getProduct } from "@/lib/catalog";
import { MockupCapture } from "./MockupCapture";

export const dynamic = "force-dynamic";

/** Development-only: renders a product's mockup jar on a transparent canvas for `npm run mockups`. */
export default async function MockupPage({ params }: { params: Promise<{ slug: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const p = await getProduct((await params).slug);
  if (!p) notFound();
  return <MockupCapture slug={p.slug} name={p.name} />;
}
