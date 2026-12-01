import { CartProvider } from "@/components/cart/CartProvider";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { WhatsAppButton } from "@/components/site/WhatsAppButton";
import { AnalyticsTags, ConsentBanner } from "@/components/site/Consent";
import { listProducts } from "@/lib/catalog";
import { getSettings } from "@/lib/settings";
import { SITE } from "@/lib/site";
import { isDemoDatabase } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [settings, products] = await Promise.all([getSettings(), listProducts()]);
  const orgLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE.name,
    url: SITE.url,
    slogan: SITE.tagline,
    email: SITE.email,
    telephone: SITE.phone,
    address: { "@type": "PostalAddress", addressLocality: "Chennai", addressRegion: "Tamil Nadu", addressCountry: "IN" },
    areaServed: "IN",
    sameAs: [SITE.instagram],
  };
  return (
    <CartProvider>
      <a href="#main" className="sr-only z-[80] rounded bg-plum px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>
      {isDemoDatabase() && (
        <p className="bg-ink px-4 py-1.5 text-center text-xs font-semibold text-lavender-soft" role="note">
          Preview with demo data: prices, orders and admin changes reset when the server restarts.
        </p>
      )}
      <Navbar
        announcement={settings.announcement}
        products={products.map((p) => ({ slug: p.slug, name: p.name, shortDescription: p.shortDescription, category: p.category }))}
      />
      <main id="main">{children}</main>
      <Footer compliance={settings.compliance} />
      <CartDrawer />
      {settings.whatsappEnabled && <WhatsAppButton />}
      <ConsentBanner />
      <AnalyticsTags />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgLd) }} />
    </CartProvider>
  );
}
