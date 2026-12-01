"use client";

import { useState } from "react";
import { OrderView, TrackForm } from "@/components/order/OrderView";
import type { PublicOrder } from "@/lib/orders";

export default function TrackPage() {
  const [data, setData] = useState<{ order: PublicOrder; live: Parameters<typeof OrderView>[0]["live"] } | null>(null);
  return (
    <div className="wrap pb-24 pt-12 sm:pt-16">
      <h1 className="text-5xl sm:text-6xl">Track your order</h1>
      <p className="mt-3 mb-10 max-w-lg text-ink-soft">Your order ID was shown on the confirmation page after checkout. Lost it? Call or WhatsApp us with your mobile number.</p>
      {data ? (
        <>
          <OrderView order={data.order} live={data.live} />
          <button type="button" className="btn btn-ghost mt-10" onClick={() => setData(null)}>
            Track another order
          </button>
        </>
      ) : (
        <TrackForm onFound={(d) => setData(d)} />
      )}
    </div>
  );
}
