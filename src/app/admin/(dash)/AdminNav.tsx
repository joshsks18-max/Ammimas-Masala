"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function AdminNav({ counts, owner }: { counts: { orders: number; reviews: number; enquiries: number; low: number }; owner: boolean }) {
  const path = usePathname();
  const items = [
    { href: "/admin", label: "Overview" },
    { href: "/admin/orders", label: "Orders", badge: counts.orders },
    { href: "/admin/products", label: "Products & stock", badge: counts.low },
    { href: "/admin/customers", label: "Customers" },
    { href: "/admin/coupons", label: "Coupons" },
    { href: "/admin/reviews", label: "Reviews", badge: counts.reviews },
    { href: "/admin/enquiries", label: "Enquiries", badge: counts.enquiries },
    ...(owner ? [{ href: "/admin/settings", label: "Settings & content" }] : []),
  ];
  return (
    <nav aria-label="Admin" className="overflow-x-auto px-3 pb-3 lg:px-3">
      <ul className="flex gap-1 lg:grid">
        {items.map((i) => {
          const active = i.href === "/admin" ? path === "/admin" : path.startsWith(i.href);
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center justify-between gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold ${active ? "bg-white/12 text-white" : "hover:bg-white/5 hover:text-white"}`}
              >
                {i.label}
                {i.badge ? <span className="rounded-full bg-turmeric px-2 text-xs font-bold text-earth">{i.badge}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
