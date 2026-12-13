import Link from "next/link";

export function CategoryNav({ cats, active }: { cats: { slug: string; name: string }[]; active?: string }) {
  const cls = (on: boolean) => `inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-4 text-sm font-medium ${on ? "border-leaf bg-leaf text-white" : "border-line bg-paper hover:border-leaf"}`;
  return (
    <nav aria-label="Filter by category" className="-mx-4 overflow-x-auto px-4">
      <ul className="flex gap-2 pb-1">
        <li><Link href="/shop" aria-current={!active ? "page" : undefined} className={cls(!active)}>Everything</Link></li>
        {cats.map((c) => (
          <li key={c.slug}><Link href={`/shop/${c.slug}`} aria-current={active === c.slug ? "page" : undefined} className={cls(active === c.slug)}>{c.name}</Link></li>
        ))}
      </ul>
    </nav>
  );
}
