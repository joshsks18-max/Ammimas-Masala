import Link from "next/link";
import { POLICIES, SITE } from "@/lib/site";
import { Wordmark } from "./Navbar";
import { NewsletterForm } from "./NewsletterForm";
import type { Settings } from "@/lib/settings";

export function Footer({ compliance }: { compliance: Settings["compliance"] }) {
  return (
    <footer className="bg-plum-deep text-lavender-soft">
      <div className="wrap grid gap-12 py-16 md:grid-cols-[1.4fr_1fr_1fr_1.3fr]">
        <div className="max-w-xs">
          <Wordmark className="text-white" />
          <p className="mt-4 text-sm leading-relaxed">{SITE.tagline}</p>
          <p className="mt-4 text-sm">Made in Chennai. Delivered across India.</p>
        </div>

        <nav aria-label="Footer">
          <h2 className="font-sans text-sm font-bold text-white">Shop</h2>
          <ul className="mt-4 grid gap-2.5 text-sm">
            <li><Link className="hover:text-white" href="/products">All products</Link></li>
            <li><Link className="hover:text-white" href="/about">About Us</Link></li>
            <li><Link className="hover:text-white" href="/contact">Contact Us</Link></li>
            <li><Link className="hover:text-white" href="/track">Track an order</Link></li>
            <li><Link className="hover:text-white" href="/cart">Cart</Link></li>
          </ul>
        </nav>

        <nav aria-label="Policies">
          <h2 className="font-sans text-sm font-bold text-white">Policies</h2>
          <ul className="mt-4 grid gap-2.5 text-sm">
            {POLICIES.map((p) => (
              <li key={p.slug}>
                <Link className="hover:text-white" href={`/policies/${p.slug}`}>{p.title}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className="font-sans text-sm font-bold text-white">Talk to us</h2>
          <ul className="mt-4 grid gap-2.5 text-sm">
            <li><a className="hover:text-white" href={SITE.phoneHref}>{SITE.phone}</a></li>
            <li><a className="hover:text-white" href={`mailto:${SITE.email}`}>{SITE.email}</a></li>
            <li><a className="hover:text-white" href={SITE.instagram} target="_blank" rel="noopener noreferrer">Instagram {SITE.instagramHandle}</a></li>
            <li>{SITE.city}</li>
          </ul>
          <div className="mt-8">
            <NewsletterForm />
          </div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="wrap flex flex-col gap-2 py-6 text-xs text-mauve sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Ammima&rsquo;s Masala</p>
          <p className="flex flex-wrap gap-x-5 gap-y-1">
            {compliance.fssai && <span>FSSAI Lic. No. {compliance.fssai}</span>}
            {compliance.gstin && <span>GSTIN {compliance.gstin}</span>}
            <Link href="/cookie-preferences" className="hover:text-white">Cookie preferences</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
