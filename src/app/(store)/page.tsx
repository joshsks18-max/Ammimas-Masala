import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BreakfastPair, type PairProduct } from "@/components/breakfast-pair";
import { MenuList } from "@/components/menu-list";
import { getCategories, getSettings, variantAvailability } from "@/lib/catalog";
import { formatINR } from "@/lib/money";
import { JsonLd, localBusinessJsonLd } from "@/lib/seo";
import { storeStatus } from "@/lib/store";
import { brandAssets } from "@/lib/brand";

export const revalidate = 300;
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const [cats, settings, status] = await Promise.all([getCategories(), getSettings(), storeStatus()]);
  const all = cats.flatMap((c) => c.products);
  const prices = all.flatMap((p) => p.variants.map((v) => v.pricePaise));
  const toPair = (slug: string): PairProduct | null => {
    const p = all.find((x) => x.slug === slug);
    return p ? { slug: p.slug, name: p.name, image: p.imagePath, variants: p.variants.map((v) => ({ id: v.id, label: v.label, pricePaise: v.pricePaise, soldOut: variantAvailability(v) === "SOLD_OUT" })) } : null;
  };
  const ghee = toPair("homemade-ghee");
  const podi = toPair("curry-leaf-idli-podi");
  const headline = (
    <>
      <h1 id="hero-title" className="text-balance text-[3.1rem] font-medium leading-[0.95] tracking-[-0.02em] min-[400px]:text-[3.5rem] md:text-[4.4rem] lg:text-[5rem]">
        Home tastes like a second&nbsp;helping.
      </h1>
      <p className="mt-4 max-w-md text-[1.05rem] text-muted">
        Ghee, podi, masalas and pastes from Ammima&rsquo;s kitchen in Chennai. Prepared after you order, sent anywhere in India.
      </p>
    </>
  );

  return (
    <>
      {prices.length > 0 && <JsonLd data={localBusinessJsonLd(settings, `${formatINR(Math.min(...prices))}–${formatINR(Math.max(...prices))}`)} />}

      <section className="mx-auto max-w-6xl px-4 pb-14 pt-6 md:pb-20 md:pt-12" aria-labelledby="hero-title">
        {ghee && podi ? (
          <BreakfastPair ghee={ghee} podi={podi} canOrder={!status.reason} photo={brandAssets.breakfastPhoto}>{headline}</BreakfastPair>
        ) : (
          headline
        )}
      </section>

      <section className="border-y border-line bg-paper" aria-labelledby="menu-title">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 md:grid-cols-[16rem_1fr] md:gap-14">
          <div>
            <h2 id="menu-title" className="font-display text-[2.6rem] leading-none">The menu</h2>
            <p className="mt-3 text-muted">Every item comes in 500 g and 1 kg. Delivery is quoted at checkout from your PIN code.</p>
            <Link href="/shop" className="btn btn-secondary mt-5">Filter and search</Link>
          </div>
          <MenuList cats={cats} />
        </div>
      </section>

      <section className="bg-leaf text-ivory" aria-labelledby="gift-title">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-2">
          <div>
            <h2 id="gift-title" className="font-display text-[2.4rem] leading-none">Gifting</h2>
            <p className="mt-3 max-w-md text-ivory/85">Add a handwritten message card to any item. For festival hampers and corporate gifts, tell us what you need and we&rsquo;ll reply with a quote.</p>
            <Link href="/gifting#enquiry" className="btn mt-5 bg-ivory text-leaf-deep hover:bg-brass-soft">Ask about gifts</Link>
          </div>
          <div>
            <h2 className="font-display text-[2.4rem] leading-none">Shops and restaurants</h2>
            <p className="mt-3 max-w-md text-ivory/85">Buying in bulk for a store, restaurant or caterer? Send us your quantities and we&rsquo;ll prepare a wholesale quote.</p>
            <Link href="/gifting?type=WHOLESALE#enquiry" className="btn mt-5 border border-ivory/60 text-ivory hover:bg-leaf-deep">Request a wholesale quote</Link>
          </div>
        </div>
      </section>
      <section id="story" className="mx-auto max-w-6xl px-4 py-16" aria-labelledby="story-title">
        <div className={`grid items-center gap-10 ${brandAssets.portrait ? "md:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)]" : ""}`}>
          {brandAssets.portrait && (
            <Image src={brandAssets.portrait.src} alt={brandAssets.portrait.alt} width={brandAssets.portrait.width} height={brandAssets.portrait.height} sizes="(min-width: 768px) 40vw, 100vw" className="rounded-[2rem] border border-brass/50 object-cover" />
          )}
          <div className="max-w-2xl">
            <h2 id="story-title" className="font-display text-[2.6rem] leading-none">Ammima&rsquo;s kitchen</h2>
            <p className="mt-5 font-display text-[1.6rem] leading-snug">
              Ammima means grandmother.
            </p>
            <p className="mt-4 text-muted">
              We are a small kitchen in Chennai. Nothing waits on a shelf: we prepare your order after it is confirmed, pack it, and send it to you, wherever you are in India.
            </p>
          </div>
        </div>
      </section>

    </>
  );
}
