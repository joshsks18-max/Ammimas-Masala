import Link from "next/link";
import type { Category } from "@/lib/catalog";

export function CategoryNav({ categories, current }: { categories: Category[]; current?: string }) {
  return (
    <nav className="cat-nav" aria-label="Menu categories">
      <div className="container">
        <ul>
          <li><Link href="/menu" aria-current={!current ? "page" : undefined}>All</Link></li>
          {categories.map((c) => (
            <li key={c.slug}><Link href={`/menu/${c.slug}`} aria-current={current === c.slug ? "page" : undefined}>{c.name}</Link></li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
