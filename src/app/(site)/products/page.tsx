import type { Metadata } from "next";
import { Suspense } from "react";
import { listProducts, toCard } from "@/lib/catalog";
import { getSettings } from "@/lib/settings";
import { Catalogue } from "@/components/product/Catalogue";

export const metadata: Metadata = {
  title: "Shop Masala, Ghee, Spice Powders & Cooking Pastes",
  description:
    "Buy homemade ghee, curry masala, turmeric powder, chilli powder and ginger garlic pastes online from Chennai. 250g, 500g and 1kg packs. 200g free with every 1kg pack.",
  alternates: { canonical: "/products" },
};

export default async function ProductsPage() {
  const [products, settings] = await Promise.all([listProducts(), getSettings()]);
  return (
    <div className="wrap pb-24 pt-12 sm:pt-16">
      <header className="mb-12 max-w-2xl">
        <h1 className="text-5xl sm:text-6xl">The kitchen shelf</h1>
        <p className="mt-4 text-lg leading-relaxed text-ink-soft">
          Six things Chennai kitchens reach for every day. Each comes in 250g, 500g and 1kg, and every 1kg pack comes with {settings.offer.freeGrams}g extra, free.
        </p>
      </header>
      <Suspense>
        <Catalogue products={products.map(toCard)} offer={settings.offer} />
      </Suspense>
    </div>
  );
}
