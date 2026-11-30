import Link from "next/link";
import { BrandMark } from "@/components/Brand";
import { CartButton } from "@/components/CartButton";
import { isStaging } from "@/lib/site";
import { loadSettings } from "@/lib/catalog";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const s = await loadSettings();
  const b = s.business;
  return (
    <>
      {isStaging() && (
        <div className="staging-banner" role="note">
          <strong>Staging preview.</strong> <span className="long">Payments are in test mode and prices, hours, delivery rules and policies are samples awaiting the owner&apos;s approval.</span><span className="short">Test payments · sample prices &amp; policies.</span>
        </div>
      )}
      <header className="site-header">
        <div className="container">
          <Link href="/" className="brand" aria-label="Ammima's Masala — home">
            <BrandMark />
            <span className="brand-name">Ammima&apos;s Masala<small>Chennai · Since Ammima</small></span>
          </Link>
          <nav aria-label="Main" className="nav-links">
            <Link href="/menu">Menu</Link>
            <Link href="/track">Track order</Link>
          </nav>
          <CartButton />
        </div>
      </header>
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="site-footer">
        <div className="container footer-grid">
          <div>
            <h2>Ammima&apos;s Masala</h2>
            <p>Recipes passed down with love &amp; memories. Authentic, homemade, flavourful — prepared in small batches in our FSSAI-certified home kitchen in {b.city}.</p>
            {b.fssaiLicense && <p className="small">FSSAI Lic. No. {b.fssaiLicense}</p>}
          </div>
          <div>
            <h2>Shop</h2>
            <ul>
              <li><Link href="/menu">Full menu</Link></li>
              <li><Link href="/menu/ghee">Homemade ghee</Link></li>
              <li><Link href="/menu/masalas">Masalas &amp; spice powders</Link></li>
              <li><Link href="/menu/pastes">Fresh pastes</Link></li>
              <li><Link href="/track">Track an order</Link></li>
              <li><Link href="/policies">Shipping, refunds &amp; privacy</Link></li>
            </ul>
          </div>
          <div>
            <h2>Talk to us</h2>
            <ul>
              <li><a href={`tel:${b.phone.replace(/\s/g, "")}`}>{b.phone}</a></li>
              <li><a href={`https://wa.me/${b.whatsapp}`} rel="noopener">WhatsApp us</a></li>
              <li><a href={`mailto:${b.email}`}>{b.email}</a></li>
              <li><a href={b.instagram} rel="noopener">Instagram @ammimas_masala</a></li>
            </ul>
          </div>
        </div>
        <div className="container"><p className="small" style={{ marginTop: 24, opacity: .7 }}>© {new Date().getFullYear()} Ammima&apos;s Masala, {b.city}. Payments secured by Razorpay — we never see or store your card details.</p></div>
      </footer>
    </>
  );
}
