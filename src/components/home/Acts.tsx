import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/lib/catalog";
import type { OfferConfig } from "@/lib/pricing";
import { formatGrams } from "@/lib/pricing";
import { ACT } from "@/components/three/stage";

function StaticVisual({ slug, alt, priority }: { slug: string; alt: string; priority?: boolean }) {
  return (
    <div className="stage-static relative mx-auto aspect-square w-full max-w-md md:absolute md:right-[6%] md:top-1/2 md:w-[38vw] md:max-w-xl md:-translate-y-1/2">
      <Image src={`/mockups/${slug}.webp`} alt={alt} fill sizes="(min-width: 768px) 38vw, 90vw" priority={priority} className="object-contain" />
    </div>
  );
}

const col = "relative z-10 max-w-[34rem]";

export function HeroAct() {
  return (
    <section data-act={ACT.hero} className="relative flex min-h-[calc(100svh-6.5rem)] items-end pb-24 md:items-center md:pb-0" aria-labelledby="hero-title">
      <div className="wrap relative">
        <StaticVisual slug="signature-chilli-powder" alt="Signature Chilli Powder jar surrounded by dried red chillies, illustrative mockup" priority />
        <div className="relative z-10 max-w-[46rem]" data-reveal>
          <h1 id="hero-title" className="text-[clamp(2.9rem,6.3vw,5.6rem)] leading-[0.95] text-ivory">
            <span className="block">The Taste of Home.</span>
            <span className="block pl-[1.2em] text-ivory/85 max-md:pl-[0.6em]">The Soul of Tradition.</span>
          </h1>
          <p className="mt-7 max-w-[30rem] text-lg leading-relaxed text-ivory/80">
            Bring authentic homemade flavours to your kitchen with Ammima&rsquo;s Masala. Crafted with care in Chennai and delivered across India.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/products" className="btn btn-spice">
              Shop Now
            </Link>
            <Link href="/about" className="btn btn-line">
              Explore Our Story
            </Link>
          </div>
        </div>
      </div>
      <a href="#from-chilli" className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-xs font-semibold text-ivory/70 md:flex" aria-label="Scroll to the next section">
        Scroll
        <span className="relative block h-9 w-5 rounded-full border border-ivory/40">
          <span className="scroll-cue absolute left-1/2 top-1.5 h-2 w-0.5 -translate-x-1/2 rounded bg-turmeric" />
        </span>
      </a>
    </section>
  );
}

const STEPS = [
  { title: "Dried red chillies", body: "Whole chillies, dried until they crackle." },
  { title: "Ground fine", body: "Broken down into a deep red powder that carries the colour into every dish." },
  { title: "Sealed for your kitchen", body: "Packed into the jar in Chennai and sent on to yours." },
];

export function TransformAct() {
  return (
    <section id="from-chilli" data-act={ACT.transform} aria-labelledby="transform-title">
      <h2 id="transform-title" className="sr-only">
        From ingredients to flavour
      </h2>
      {STEPS.map((s, i) => (
        <div key={s.title} className="flex min-h-[100svh] items-end pb-24 md:items-center md:pb-0">
          <div className="wrap">
            <div className={col} data-reveal>
              <p className="text-sm font-semibold text-turmeric">Step {i + 1} of 3</p>
              <p className="mt-3 font-display text-[clamp(2.4rem,6vw,4.4rem)] leading-[0.98]">{s.title}</p>
              <p className="mt-4 max-w-sm text-lg leading-relaxed text-ivory/75">{s.body}</p>
            </div>
          </div>
        </div>
      ))}
    </section>
  );
}

export function ProductActs({ products, offer }: { products: Product[]; offer: OfferConfig }) {
  return (
    <section aria-labelledby="range-title">
      <h2 id="range-title" className="sr-only">
        Explore the six products
      </h2>
      {products.map((p, i) => (
        <article key={p.slug} data-act={ACT.products + i} className="relative flex min-h-[110svh] items-end pb-24 md:items-center md:pb-0" aria-labelledby={`act-${p.slug}`}>
          <div className="wrap relative">
            <StaticVisual slug={p.slug} alt={`${p.name} jar, illustrative mockup`} />
            <div className={col} data-reveal>
              <p className="text-sm font-semibold tabular-nums text-ivory/60">
                {i + 1} / {products.length}
              </p>
              <h3 id={`act-${p.slug}`} className="mt-3 text-[clamp(2.3rem,6.2vw,4.8rem)] leading-[0.95]">
                {p.name}
              </h3>
              <p className="mt-5 max-w-[28rem] text-lg leading-relaxed text-ivory/80">
                <span className="md:hidden">{p.shortDescription}</span>
                <span className="max-md:hidden">{p.description}</span>
              </p>
              <p className="mt-6 text-sm text-ivory/70">
                Packs: {p.variants.map((v) => v.size).join(", ")}
                {offer.enabled && (
                  <>
                    {" "}
                    <span className="offer-badge ml-1 align-middle">{offer.label} with {offer.eligibleSize}</span>
                  </>
                )}
              </p>
              <Link href={`/products/${p.slug}`} className="btn btn-spice mt-7">
                Shop Now<span className="sr-only">: {p.name}</span>
              </Link>
            </div>
          </div>
        </article>
      ))}
    </section>
  );
}

export function OfferAct({ offer, act }: { offer: OfferConfig; act: number }) {
  const total = 1000 + offer.freeGrams;
  return (
    <section data-act={act} data-stage-end className="relative flex min-h-[150svh] items-start pt-[30svh]" aria-labelledby="offer-title">
      <div className="wrap relative">
        <StaticVisual slug="signature-chilli-powder" alt="A 1kg jar with a complimentary 200g jar beside it, illustrative mockup" />
        <div className={col} data-reveal>
          <h2 id="offer-title" className="text-[clamp(2.8rem,7vw,5.4rem)] leading-[0.94]">
            More Flavour. More Value.
          </h2>
          <p className="mt-6 max-w-sm text-lg leading-relaxed text-ivory/80">
            Buy any {offer.eligibleSize} pack and enjoy an additional {formatGrams(offer.freeGrams)} absolutely FREE.
          </p>
          <p className="mt-8 flex items-baseline gap-3 font-display text-4xl tabular-nums sm:text-5xl" aria-label={`1kg plus ${offer.freeGrams}g free equals ${formatGrams(total)}`}>
            <span>1kg</span>
            <span className="text-ivory/50">+</span>
            <span className="text-turmeric">{formatGrams(offer.freeGrams)}</span>
            <span className="text-ivory/50">=</span>
            <span>{formatGrams(total)}</span>
          </p>
          <Link href="/products?offer=1" className="btn btn-spice mt-9">
            Claim Your Offer
          </Link>
        </div>
      </div>
    </section>
  );
}
