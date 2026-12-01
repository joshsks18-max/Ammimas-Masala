import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { listProducts } from "@/lib/catalog";
import { Kolam } from "@/components/home/Kolam";
import { Parallax } from "@/components/Parallax";
import { productImageSrc } from "@/components/ProductImage";

export const metadata: Metadata = {
  title: "About Us",
  description: "Ammima's Masala makes homemade-style masala, ghee and cooking pastes in Chennai and delivers them to kitchens across India.",
  alternates: { canonical: "/about" },
};

const SECTIONS = [
  {
    id: "who",
    title: "Who we are",
    body: "Ammima's Masala is a food brand from Chennai. We make the everyday essentials of a South Indian kitchen: ghee, a curry masala, turmeric and chilli powders, and two fresh cooking pastes.",
  },
  {
    id: "philosophy",
    title: "Our philosophy",
    body: "Cook the way home cooks do, and make flavours you recognise from your own kitchen.",
  },
  {
    id: "homemade",
    title: "Our connection to homemade flavours",
    body: "The taste we chase is the one you grew up with: masala that smells right the moment it hits hot oil, ghee that turns plain rice into a meal.",
  },
  {
    id: "quality",
    title: "Our approach to quality",
    body: "Quality starts with what goes in the jar. Each product page lists its ingredients, nutrition, storage and shelf life as we confirm them, so you know exactly what you're cooking with.",
  },
  {
    id: "chennai",
    title: "Our Chennai roots",
    body: "Every jar is made and packed in Chennai, in the city whose kitchens shaped our recipes.",
  },
  {
    id: "vision",
    title: "Our vision for kitchens across India",
    body: "Wherever you cook, in Chennai or a thousand kilometres away, we want the taste of a Tamil home kitchen to be one order away.",
  },
];

export default async function AboutPage() {
  const [settings, products] = await Promise.all([getSettings(), listProducts()]);
  return (
    <div className="pb-24">
      <header className="relative overflow-hidden bg-plum-deep text-white">
        <div className="wrap grid items-center gap-10 py-20 sm:py-28 md:grid-cols-[1.3fr_1fr]">
          <div className="max-w-2xl">
            <h1 className="text-[clamp(3rem,7vw,5.6rem)] leading-[0.95]">Rooted in Tradition. Made for Every Kitchen.</h1>
            <p className="mt-8 max-w-xl text-lg leading-relaxed text-lavender-soft">
              {settings.content.aboutIntro ||
                "We're a Chennai food brand making masala, ghee and cooking pastes the way they're made at home, for kitchens across India."}
            </p>
          </div>
          <Parallax distance={50} className="mx-auto w-full max-w-sm text-lavender">
            <Kolam n={5} className="w-full rotate-45 scale-[0.78]" />
          </Parallax>
        </div>
      </header>

      <div className="wrap mt-20 grid gap-20 sm:mt-28 sm:gap-28">
        {SECTIONS.map((s, i) => (
          <section key={s.id} aria-labelledby={s.id} className={`grid items-center gap-10 md:grid-cols-2 ${i % 2 ? "md:[&>*:first-child]:order-2" : ""}`}>
            <div className="max-w-lg">
              <h2 id={s.id} className="text-4xl sm:text-5xl">
                {s.title}
              </h2>
              <p className="mt-5 text-lg leading-relaxed text-ink-soft">{s.body}</p>
            </div>
            {i === 0 || i === 3 ? (
              <Parallax distance={40}>
                <div className="relative mx-auto aspect-square w-full max-w-md rounded-[2rem] bg-gradient-to-b from-lavender-soft to-lavender">
                  <Image
                    src={productImageSrc(products[i === 0 ? 0 : 3]?.slug ?? "signature-chilli-powder", products[i === 0 ? 0 : 3]?.imageId ?? null)}
                    alt={`${products[i === 0 ? 0 : 3]?.name ?? "Product"} jar`}
                    fill
                    sizes="(min-width: 768px) 40vw, 90vw"
                    className="object-contain p-10"
                  />
                </div>
              </Parallax>
            ) : (
              <div className="hidden md:block" aria-hidden="true">
                <div className="mx-auto h-px w-2/3 bg-mauve/50" />
              </div>
            )}
          </section>
        ))}

        <section aria-labelledby="our-products" className="rounded-[2rem] bg-white p-8 sm:p-12">
          <h2 id="our-products" className="text-4xl sm:text-5xl">
            Our products
          </h2>
          <ul className="mt-8 grid gap-x-10 gap-y-4 sm:grid-cols-2">
            {products.map((p) => (
              <li key={p.id}>
                <Link href={`/products/${p.slug}`} className="group block">
                  <span className="font-semibold group-hover:text-plum">{p.name}</span>
                  <span className="block text-sm text-ink-soft">{p.shortDescription}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/products" className="btn btn-primary mt-10">
            Shop the range
          </Link>
        </section>
      </div>
    </div>
  );
}
