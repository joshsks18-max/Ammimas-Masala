import Link from "next/link";
import { listApprovedReviews, listProducts, toCard } from "@/lib/catalog";
import { getSettings } from "@/lib/settings";
import { HomeStage } from "@/components/home/HomeStage";
import { HeroAct, OfferAct, ProductActs, TransformAct } from "@/components/home/Acts";
import { ProductCard } from "@/components/product/ProductCard";
import { Kolam } from "@/components/home/Kolam";
import { IndiaMap } from "@/components/home/IndiaMap";
import { PincodeChecker } from "@/components/PincodeChecker";
import { ReviewList } from "@/components/reviews/Reviews";
import { ReviewForm } from "@/components/reviews/ReviewForm";
import { InstagramFeed } from "@/components/home/InstagramFeed";

export default async function HomePage() {
  const [products, settings, reviews] = await Promise.all([listProducts(), getSettings(), listApprovedReviews(undefined, 6)]);
  const showcase = products.filter((p) => p.slug in SHOWCASE_ORDER).sort((a, b) => SHOWCASE_ORDER[a.slug] - SHOWCASE_ORDER[b.slug]);

  return (
    <HomeStage products={showcase.map((p) => ({ slug: p.slug, name: p.name }))}>
      <HeroAct />
      <TransformAct />
      <ProductActs products={showcase} offer={settings.offer} />
      <OfferAct offer={settings.offer} act={2 + showcase.length} />

      {/* Everything below sits on solid ground and covers the stage. */}
      <section id="shop" className="relative bg-mist py-24 text-ink sm:py-32" aria-labelledby="shop-title">
        <div className="wrap">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <h2 id="shop-title" className="text-5xl sm:text-6xl">
                Shop our collection
              </h2>
              <p className="mt-4 text-lg text-ink-soft">Pick a pack size, and the 1kg packs come with {settings.offer.freeGrams}g more in the box.</p>
            </div>
            <Link href="/products" className="btn btn-ghost">
              See all products
            </Link>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => (
              <ProductCard key={p.id} product={toCard(p)} offer={settings.offer} />
            ))}
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-earth py-24 text-ivory sm:py-32" aria-labelledby="story-title">
        <div className="wrap grid items-center gap-16 md:grid-cols-[1.1fr_1fr]">
          <div className="max-w-xl">
            <h2 id="story-title" className="text-[clamp(2.8rem,6vw,4.6rem)] leading-[0.98]">
              Every Flavour Has a Story.
            </h2>
            <div className="prose-plain mt-8 text-lg leading-relaxed text-ivory/80">
              {settings.content.storyBody ? (
                settings.content.storyBody.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)
              ) : (
                <>
                  <p>
                    In a Tamil kitchen, recipes are learned by watching: how long the chillies roast, the smell that tells you the masala is ready, the
                    spoon of ghee that finishes the rice.
                  </p>
                  <p>Ammima&rsquo;s Masala makes the everyday essentials of that kitchen, the way they&rsquo;re made at home, and sends them from Chennai to yours.</p>
                </>
              )}
            </div>
            <Link href="/about" className="btn btn-spice mt-10">
              Discover Our Story
            </Link>
          </div>
          <div className="relative mx-auto w-full max-w-md text-turmeric">
            <Kolam n={5} className="w-full rotate-45 scale-[0.78] opacity-90" />
            <p className="mt-6 text-center text-sm text-ivory/60">A pulli kolam, drawn at the threshold of Tamil homes each morning.</p>
          </div>
        </div>
      </section>

      <section className="relative bg-plum-deep py-24 text-white sm:py-32" aria-labelledby="map-title">
        <div className="wrap grid items-center gap-14 lg:grid-cols-[1fr_1.1fr]">
          <div className="max-w-md">
            <h2 id="map-title" className="text-[clamp(2.6rem,5.6vw,4.2rem)] leading-[0.98]">
              Made in Chennai. Delivered Across India.
            </h2>
            <p className="mt-6 text-lg leading-relaxed text-lavender-soft">Packed in Chennai and sent by courier to homes across the country.</p>
            <div className="mt-10">
              <PincodeChecker tone="dark" id="home-pin" />
            </div>
          </div>
          <IndiaMap />
        </div>
      </section>

      <section className="relative bg-mist py-24 text-ink sm:py-32" aria-labelledby="reviews-title">
        <div className="wrap">
          <h2 id="reviews-title" className="text-5xl sm:text-6xl">
            From your kitchens
          </h2>
          {reviews.length === 0 ? (
            <div className="mt-10 grid gap-6 rounded-3xl bg-lavender-soft p-8 sm:p-12 md:grid-cols-[1fr_auto] md:items-center">
              <div className="max-w-lg">
                <p className="font-display text-3xl">No reviews yet</p>
                <p className="mt-3 text-ink-soft">Cooked with something from us? Tell others how it turned out. Reviews from orders show a verified badge.</p>
              </div>
              <ReviewForm products={products.map((p) => ({ id: p.id, name: p.name }))} />
            </div>
          ) : (
            <>
              <div className="mt-10">
                <ReviewList reviews={reviews} />
              </div>
              <div className="mt-10">
                <ReviewForm products={products.map((p) => ({ id: p.id, name: p.name }))} />
              </div>
            </>
          )}
        </div>
      </section>

      <section className="relative bg-lavender-soft py-24 text-ink sm:py-28" aria-labelledby="insta-title">
        <div className="wrap">
          <h2 id="insta-title" className="text-5xl">
            @ammimas_masala
          </h2>
          <div className="mt-8">
            <InstagramFeed posts={settings.instagramPosts} />
          </div>
        </div>
      </section>
    </HomeStage>
  );
}

const SHOWCASE_ORDER: Record<string, number> = {
  "homemade-ghee": 0,
  "all-in-one-curry-masala": 1,
  "organic-turmeric-powder": 2,
  "signature-chilli-powder": 3,
  "ginger-garlic-paste": 4,
  "green-chilli-coriander-ginger-garlic-paste": 5,
};
