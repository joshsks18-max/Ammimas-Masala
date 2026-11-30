import Link from "next/link";
import Image, { getImageProps } from "next/image";
import { loadCatalog, loadClosures, loadSettings, fromPrice, isAvailable } from "@/lib/catalog";
import { storeStatus, pickupSlots, dispatchDate } from "@/lib/fulfillment";
import { formatINR } from "@/lib/money";
import { fmtDay, fmtTime, istParts } from "@/lib/time";
import { dishPath, siteUrl } from "@/lib/site";
import { HeroMedia } from "@/components/HeroMedia";
import { ProductCard } from "@/components/ProductCard";
import { JsonLd } from "@/components/JsonLd";

export const metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const [settings, closures, { products }] = await Promise.all([loadSettings(), loadClosures(), loadCatalog()]);
  const now = new Date();
  const store = storeStatus(settings, closures, now);
  const firstSlot = pickupSlots(settings, closures, now)[0];
  const dispatch = dispatchDate(settings, closures, now);
  const signatures = products.filter((p) => p.isSignature);
  const chilli = products.find((p) => p.slug === "signature-chilli-powder");

  const common = { alt: "Close-up of Ammima's golden homemade ghee in a glass jar beside brass bowls of Signature Chilli Powder and All-in-One Curry Masala on a sunlit wooden table", sizes: "(min-width: 760px) 50vw, 100vw", quality: 75 };
  const { props: { srcSet: desktop } } = getImageProps({ ...common, src: "/images/hero.jpg", width: 960, height: 720 });
  const { props: { srcSet: mobile, ...rest } } = getImageProps({ ...common, src: "/images/hero-portrait.jpg", width: 540, height: 720, priority: true });

  const slotLabel = firstSlot ? `${istParts(new Date(firstSlot.start)).dateKey === istParts(now).dateKey ? "today" : fmtDay(new Date(firstSlot.start))} from ${fmtTime(new Date(firstSlot.start))}` : null;

  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "LocalBusiness", "@id": `${siteUrl()}/#business`,
        name: "Ammima's Masala", url: siteUrl(), image: `${siteUrl()}/images/og-default.jpg`,
        description: "FSSAI-certified home kitchen in Chennai making homemade ghee, curry masala, chilli powder and fresh pastes.",
        telephone: settings.business.phone.replace(/\s/g, ""), email: settings.business.email,
        address: { "@type": "PostalAddress", addressLocality: settings.business.city, addressRegion: settings.business.region, addressCountry: "IN" },
        areaServed: { "@type": "Country", name: "India" }, sameAs: [settings.business.instagram],
        priceRange: `${formatINR(Math.min(...products.map(fromPrice)))}–${formatINR(Math.max(...products.flatMap((p) => p.variants.map((v) => v.pricePaise))))}`,
        currenciesAccepted: "INR", paymentAccepted: "RuPay, UPI, Credit Card, Debit Card, Net Banking",
      }} />

      <section className="hero" aria-labelledby="hero-title">
        <div className="container hero-grid">
          <HeroMedia>
            <picture>
              <source media="(min-width: 760px)" srcSet={desktop} />
              <source media="(max-width: 759px)" srcSet={mobile} />
              {/* eslint-disable-next-line jsx-a11y/alt-text */}
              <img {...rest} fetchPriority="high" />
            </picture>
          </HeroMedia>
          <div className="hero-copy">
            <span className="eyebrow">Homemade in Chennai · FSSAI certified</span>
            <h1 id="hero-title">Ammima&apos;s Masala — <em>her kitchen, in every spoon.</em></h1>
            <p className="hero-lede">Golden homemade ghee, our All-in-One Curry Masala and Signature Chilli Powder from whole red chillies. Small batches, no preservatives, recipes passed down with love.</p>
            <ul className="availability" aria-label="Ordering availability">
              <li><span className={`dot${store.orderingOpen ? "" : " off"}`} aria-hidden="true" />{store.orderingOpen ? `Delivery across India${dispatch ? ` · dispatch ${istParts(dispatch).dateKey === istParts(now).dateKey ? "today" : fmtDay(dispatch)}` : ""}` : "Online ordering paused"}</li>
              {settings.pickup.enabled && <li><span className={`dot${slotLabel ? "" : " off"}`} aria-hidden="true" />{slotLabel ? `Pickup in Chennai ${slotLabel}` : "Pickup unavailable"}</li>}
            </ul>
            <div className="hero-ctas">
              <Link href="/menu" className="btn btn-primary btn-lg">Order now</Link>
              {chilli && <Link href={dishPath(chilli.categorySlug, chilli.slug)} className="btn btn-secondary btn-lg">Signature chilli</Link>}
            </div>
            <p className="small muted" style={{ marginTop: 12 }}>{store.headline}</p>
          </div>
        </div>
      </section>

      <div className="band">
        <ul className="container trust">
          <li><Icon d="M12 2 4 6v6c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V6z" /><span><strong>FSSAI certified</strong>Hygienically prepared &amp; packed</span></li>
          <li><Icon d="M12 21c-4-3-7-6.5-7-11a7 7 0 0 1 14 0c0 4.5-3 8-7 11z" /><span><strong>100% natural</strong>No preservatives or artificial colour</span></li>
          <li><Icon d="M3 7h13v10H3zM16 10h4l1 3v4h-5" /><span><strong>Pan-India delivery</strong>Free shipping on most PIN codes</span></li>
          <li><Icon d="M4 12h16M4 12l6-6M4 12l6 6" /><span><strong>RuPay &amp; UPI</strong>Secure checkout by Razorpay</span></li>
        </ul>
      </div>

      <section className="section" aria-labelledby="sig-title">
        <div className="container">
          <div className="section-head">
            <div><span className="eyebrow">The signatures</span><h2 id="sig-title">Three jars Ammima is famous for</h2></div>
            <Link href="/menu" className="btn btn-secondary">See full menu</Link>
          </div>
          <div className="grid">
            {signatures.map((p) => <ProductCard key={p.id} p={p} available={isAvailable(p)} />)}
          </div>
        </div>
      </section>

      <section className="section band" aria-labelledby="how-title">
        <div className="container">
          <span className="eyebrow">Simple &amp; secure</span>
          <h2 id="how-title">How ordering works</h2>
          <ol className="steps">
            <li><h3>Choose your jars</h3><p className="muted">Pick sizes and packaging. Every 1 kg pack comes with 200 g extra, free.</p></li>
            <li><h3>Pay securely</h3><p className="muted">RuPay, UPI, cards or netbanking through Razorpay. No account needed.</p></li>
            <li><h3>Track it live</h3><p className="muted">A private tracking link shows every update from our kitchen until it reaches you.</p></li>
          </ol>
        </div>
      </section>

      <section className="section" aria-labelledby="story-title">
        <div className="container story">
          <div className="frame"><Image src="/images/kitchen.jpg" alt="A clay pot of spiced gravy simmering on a wooden kitchen table surrounded by brass spice bowls and curry leaves" width={960} height={720} sizes="(min-width: 860px) 50vw, 100vw" quality={70} /></div>
          <div>
            <span className="eyebrow">Our story</span>
            <h2 id="story-title">From our kitchen to yours — tradition in every bite</h2>
            <p>Ammima&apos;s Masala was born from family recipes passed down with love and memories. Whether it&apos;s a ladle of golden ghee over steaming rice or our curry masala slow-simmering in a clay pot for Sunday mutton gravy, every jar carries the aroma of a traditional home kitchen.</p>
            <p>We start with honest, whole ingredients — sun-dried red chillies, freshly peeled garlic, crisp ginger, green chillies and coriander — prepared in small batches with zero preservatives.</p>
            <figure style={{ margin: "24px 0 0" }}>
              <blockquote className="quote">“Received such good quality ready to use food products manufactured at home and so well packed. Well done and good luck ma.”</blockquote>
              <figcaption className="small muted">— Verified customer review</figcaption>
            </figure>
          </div>
        </div>
      </section>
    </>
  );
}

function Icon({ d }: { d: string }) {
  return <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}
