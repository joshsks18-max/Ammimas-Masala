import Image from "next/image";
import Link from "next/link";
import { HeaderActions } from "@/components/header-actions";
import { Announcer } from "@/components/announcer";
import { getSettings } from "@/lib/catalog";
import { storeStatus } from "@/lib/store";
import { env } from "@/lib/env";
import { brandAssets, INSTAGRAM_URL } from "@/lib/brand";

const nav = [
  ["/shop", "Shop"],
  ["/gifting", "Gifting & wholesale"],
  ["/#story", "Our story"],
  ["/faq", "FAQ"],
] as const;

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [s, status] = await Promise.all([getSettings(), storeStatus()]);
  const testMode = env().PAYMENT_PROVIDER === "mock" || env().RAZORPAY_KEY_ID.startsWith("rzp_test");
  const notes = [env().APP_ENV !== "production" && "everything here is test data", status.isSampleContent && "sample delivery fees, hours and label details", testMode && "test payments only, no money is charged"].filter(Boolean);
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      {notes.length > 0 && (
        <div className="bg-leaf-deep px-4 py-1.5 text-center text-xs text-ivory sm:text-sm" role="note">
          <strong>Private preview:</strong> {notes.join("; ")}.
        </div>
      )}
      {status.reason && <div className="bg-chilli px-4 py-2 text-center text-sm text-white" role="alert">{status.reason}</div>}
      <header className="sticky top-0 z-40 border-b border-line/80 bg-ivory/92 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2">
          <Link href="/" className="flex min-h-11 items-center gap-2.5" aria-label="Ammima's Masala home">
            {brandAssets.emblem && <Image src={brandAssets.emblem.src} alt="" width={40} height={40} className="h-10 w-10" />}
            <span className="font-display text-[1.6rem] font-semibold leading-none tracking-tight">Ammima&rsquo;s Masala</span>
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {nav.map(([href, label]) => (
              <Link key={href} href={href} className="inline-flex min-h-11 items-center px-3 text-[0.95rem] font-medium hover:text-leaf hover:underline hover:underline-offset-4">{label}</Link>
            ))}
          </nav>
          <HeaderActions />
        </div>
        <nav aria-label="Main (mobile)" className="overflow-x-auto border-t border-line/60 md:hidden">
          <ul className="flex gap-1 px-2">
            {nav.map(([href, label]) => (
              <li key={href}><Link href={href} className="inline-flex min-h-11 items-center whitespace-nowrap px-2.5 text-sm font-medium">{label}</Link></li>
            ))}
          </ul>
        </nav>
      </header>
      <main id="main" tabIndex={-1} className="outline-none">{children}</main>
      <footer className="mt-16 bg-leaf-deep text-ivory">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-[calc(2.5rem+var(--launcher-clearance))] pt-12 sm:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <p className="font-display text-3xl">Ammima&rsquo;s Masala</p>
            <p className="mt-2 max-w-xs text-sm text-ivory/80">A Chennai kitchen. Everything is prepared after you order and sent across India.</p>
            <a className="mt-4 inline-flex min-h-11 items-center text-sm underline underline-offset-4" href={INSTAGRAM_URL} rel="noopener">Instagram: @ammimas_masala</a>
          </div>
          <div>
            <h2 className="font-sans text-sm font-semibold text-brass-soft">Help with an order</h2>
            <ul className="mt-2 text-sm">
              <li><a className="inline-flex min-h-11 items-center hover:underline" href={`tel:${s.contactPhone.replace(/\s/g, "")}`}>Call {s.contactPhone}</a></li>
              {s.contactWhatsapp && <li><a className="inline-flex min-h-11 items-center hover:underline" href={`https://wa.me/${s.contactWhatsapp}`} rel="noopener">WhatsApp us</a></li>}
              <li><a className="inline-flex min-h-11 items-center hover:underline" href={`mailto:${s.contactEmail}`}>Email us</a></li>
              <li><Link className="inline-flex min-h-11 items-center hover:underline" href="/faq">Questions and answers</Link></li>
            </ul>
          </div>
          <div>
            <h2 className="font-sans text-sm font-semibold text-brass-soft">Policies</h2>
            <ul className="mt-2 text-sm">
              <li><Link className="inline-flex min-h-11 items-center hover:underline" href="/policies/shipping">Shipping</Link></li>
              <li><Link className="inline-flex min-h-11 items-center hover:underline" href="/policies/refunds">Cancellations and refunds</Link></li>
              <li><Link className="inline-flex min-h-11 items-center hover:underline" href="/policies/privacy">Privacy</Link></li>
              <li><Link className="inline-flex min-h-11 items-center hover:underline" href="/policies/terms">Terms</Link></li>
            </ul>
          </div>
        </div>
        <p className="border-t border-ivory/15 py-5 text-center text-xs text-ivory/70">© {new Date().getFullYear()} Ammima&rsquo;s Masala, Chennai. Prices in ₹.</p>
      </footer>
      <Announcer />
    </>
  );
}
