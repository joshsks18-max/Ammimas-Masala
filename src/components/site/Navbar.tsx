"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { categoryLabel } from "@/lib/pricing";

type SearchItem = { slug: string; name: string; shortDescription: string; category: string };

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/products", label: "Products" },
  { href: "/about", label: "About Us" },
  { href: "/contact", label: "Contact Us" },
];

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-display text-[1.6rem] font-semibold leading-none tracking-tight ${className}`}>
      Ammima&rsquo;s <span className="font-medium italic">Masala</span>
    </span>
  );
}

export function Navbar({ announcement, products }: { announcement: string; products: SearchItem[] }) {
  const pathname = usePathname();
  const onStage = pathname === "/";
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const { count, setOpen, ready } = useCart();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => setMenu(false), [pathname]);

  const solid = scrolled || menu || !onStage;
  const bar = onStage
    ? solid
      ? "bg-earth/92 text-ivory backdrop-blur-md shadow-[0_1px_0_rgba(255,245,229,0.08)]"
      : "bg-transparent text-ivory"
    : "bg-mist/95 text-ink backdrop-blur-md shadow-[0_1px_0_rgba(86,61,103,0.12)]";

  return (
    <>
      <div className={`relative z-50 text-center text-xs font-semibold tracking-wide sm:text-sm ${onStage ? "bg-chilli text-ivory" : "bg-plum text-white"}`}>
        <p className="wrap py-2">{announcement}</p>
      </div>
      <header className={`sticky top-0 z-50 transition-[background-color,box-shadow] duration-300 ${bar} ${onStage ? "stage" : ""}`}>
        <nav className="wrap flex h-16 items-center justify-between gap-4" aria-label="Main">
          <Link href="/" aria-label="Ammima's Masala, home">
            <Wordmark />
          </Link>
          <ul className="hidden items-center gap-1 md:flex">
            {LINKS.map((l) => {
              const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
              return (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                      active ? (onStage ? "text-turmeric" : "text-plum") : onStage ? "hover:text-turmeric" : "hover:text-plum"
                    }`}
                  >
                    {l.label}
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="flex items-center gap-1">
            <IconButton label="Search products" onClick={() => setSearch(true)}>
              <circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <path d="M15 15l4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </IconButton>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="relative grid h-11 w-11 place-items-center rounded-full transition-colors hover:bg-current/10"
              aria-label={`Open cart, ${count} ${count === 1 ? "item" : "items"}`}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 8h14l-1.3 11.2a1.5 1.5 0 0 1-1.5 1.3H7.8a1.5 1.5 0 0 1-1.5-1.3L5 8Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M9 10V6.5a3 3 0 0 1 6 0V10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              {ready && count > 0 && (
                <span className={`absolute right-0.5 top-0.5 grid min-w-5 place-items-center rounded-full px-1 text-[11px] font-bold leading-5 ${onStage ? "bg-turmeric text-earth" : "bg-plum text-white"}`}>
                  {count}
                </span>
              )}
            </button>
            <button
              type="button"
              className="grid h-11 w-11 place-items-center rounded-full md:hidden"
              aria-expanded={menu}
              aria-controls="mobile-menu"
              aria-label={menu ? "Close menu" : "Open menu"}
              onClick={() => setMenu((m) => !m)}
            >
              <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
                {menu ? (
                  <path d="M5 5l12 12M17 5L5 17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                ) : (
                  <path d="M3 7h16M3 15h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                )}
              </svg>
            </button>
          </div>
        </nav>
        {menu && (
          <div id="mobile-menu" className="wrap pb-6 md:hidden">
            <ul className="grid gap-1 border-t border-current/15 pt-3">
              {LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="block py-3 font-display text-3xl">
                    {l.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/track" className="block py-3 text-sm font-semibold">
                  Track an order
                </Link>
              </li>
            </ul>
          </div>
        )}
      </header>
      {search && <SearchDialog products={products} onClose={() => setSearch(false)} />}
    </>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="grid h-11 w-11 place-items-center rounded-full transition-colors hover:bg-current/10">
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

function SearchDialog({ products, onClose }: { products: SearchItem[]; onClose: () => void }) {
  const [term, setTerm] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  useEffect(() => {
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const results = useMemo(() => {
    const t = term.trim().toLowerCase();
    if (!t) return products;
    return products.filter((p) => `${p.name} ${p.shortDescription} ${categoryLabel(p.category)}`.toLowerCase().includes(t));
  }, [term, products]);

  return (
    <div className="fixed inset-0 z-[70] bg-ink/50 p-4 pt-[12vh]" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Search products" className="mx-auto max-w-xl overflow-hidden rounded-2xl bg-mist text-ink shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onClose();
            router.push(`/products?q=${encodeURIComponent(term.trim())}`);
          }}
          className="border-b border-mauve/30 p-3"
        >
          <label htmlFor="site-search" className="sr-only">
            Search products
          </label>
          <input
            ref={input}
            id="site-search"
            type="search"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Search ghee, turmeric, pastes…"
            className="w-full bg-transparent px-3 py-3 text-lg outline-none placeholder:text-ink-soft/70"
            autoComplete="off"
          />
        </form>
        <ul className="max-h-[50vh] overflow-y-auto p-2" aria-live="polite">
          {results.length === 0 && <li className="px-4 py-6 text-ink-soft">No products match &ldquo;{term}&rdquo;. Try a spice or a dish.</li>}
          {results.map((p) => (
            <li key={p.slug}>
              <Link href={`/products/${p.slug}`} onClick={onClose} className="block rounded-xl px-4 py-3 hover:bg-lavender-soft">
                <span className="block font-semibold">{p.name}</span>
                <span className="block text-sm text-ink-soft">{p.shortDescription}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
