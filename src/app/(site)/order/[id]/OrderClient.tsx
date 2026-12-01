"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { OrderView, TrackForm } from "@/components/order/OrderView";
import type { PublicOrder } from "@/lib/orders";

type Data = { order: PublicOrder; live: Parameters<typeof OrderView>[0]["live"] };

export function OrderClient({ id }: { id: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [needsPhone, setNeedsPhone] = useState(false);
  const [fresh, setFresh] = useState(false);

  useEffect(() => {
    let saved: { orderId: string; phone: string } | null = null;
    try {
      saved = JSON.parse(sessionStorage.getItem("am_last_order") ?? "null");
    } catch {
      saved = null;
    }
    if (saved?.orderId !== id) {
      setNeedsPhone(true);
      return;
    }
    setFresh(true);
    fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(saved) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (d ? setData(d) : setNeedsPhone(true)));
  }, [id]);

  return (
    <div className="wrap pb-24 pt-12 sm:pt-16">
      {data ? (
        <>
          <OrderView order={data.order} live={data.live} fresh={fresh} />
          <div className="mt-10 flex flex-wrap gap-3">
            <Link href="/products" className="btn btn-primary">
              Continue shopping
            </Link>
            <Link href="/track" className="btn btn-ghost">
              Track another order
            </Link>
          </div>
        </>
      ) : needsPhone ? (
        <>
          <h1 className="text-5xl">Order {id}</h1>
          <p className="mt-3 mb-8 text-ink-soft">Enter the mobile number used at checkout to see this order.</p>
          <TrackForm defaultId={id} onFound={(d) => setData(d)} />
        </>
      ) : (
        <p className="text-ink-soft" role="status">
          Loading your order…
        </p>
      )}
    </div>
  );
}
