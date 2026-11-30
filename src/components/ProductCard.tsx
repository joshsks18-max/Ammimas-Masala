import Image from "next/image";
import Link from "next/link";
import type { CatalogProduct } from "@/lib/pricing";
import { formatINR } from "@/lib/money";
import { dishPath } from "@/lib/site";
import { fromPrice } from "@/lib/catalog";

export function ProductCard({ p, available, priority = false }: { p: CatalogProduct; available: boolean; priority?: boolean }) {
  return (
    <article className="card">
      {p.isSignature && <span className="badge badge-signature">Signature</span>}
      <div className="card-media">
        <Image src={p.image} alt={p.imageAlt} width={480} height={360} sizes="(min-width: 1100px) 360px, (min-width: 600px) 45vw, 100vw" quality={70} priority={priority} />
      </div>
      <div className="card-body">
        <span className="card-tagline">{p.tagline}</span>
        <h3><Link href={dishPath(p.categorySlug, p.slug)}>{p.name}</Link></h3>
        <p className="card-desc">{p.description}</p>
        <div className="card-foot">
          <span className="price"><span className="muted small" style={{ fontWeight: 400 }}>from </span>{formatINR(fromPrice(p))}</span>
          {available ? <span className="badge">Available</span> : <span className="badge badge-soldout">Sold out</span>}
        </div>
      </div>
    </article>
  );
}
