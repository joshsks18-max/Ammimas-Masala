import type { Metadata } from "next";
import { EnquiryForm } from "@/components/enquiry-form";

export const metadata: Metadata = {
  title: "Gifting, hampers and wholesale",
  description: "Festival hampers, corporate gifts and wholesale quotes for shops and restaurants from Ammima's Masala, Chennai.",
  alternates: { canonical: "/gifting" },
};

export default async function Gifting({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const t = (await searchParams).type;
  const initial = t === "WHOLESALE" || t === "CORPORATE" ? t : "GIFTING";
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-[3rem] leading-none">Gifting and wholesale</h1>
      <div className="mt-8 grid gap-12 md:grid-cols-[1fr_1.2fr]">
        <div className="space-y-8">
          <section aria-labelledby="g1">
            <h2 id="g1" className="text-[1.9rem]">A message with any order</h2>
            <p className="mt-2 text-muted">Every product page lets you add a handwritten message card. Send the order straight to the person you&rsquo;re gifting.</p>
          </section>
          <section aria-labelledby="g2">
            <h2 id="g2" className="text-[1.9rem]">Hampers and corporate gifts</h2>
            <p className="mt-2 text-muted">For festival hampers or gifts for a team, tell us the products, how many, and the date you need them. We&rsquo;ll reply with a quote.</p>
          </section>
          <section aria-labelledby="g3">
            <h2 id="g3" className="text-[1.9rem]">Shops, restaurants and caterers</h2>
            <p className="mt-2 text-muted">Wholesale prices are set per account after we talk. Send the products and monthly quantities you&rsquo;re thinking of.</p>
          </section>
        </div>
        <section id="enquiry" aria-labelledby="eq" className="rounded-[1.75rem] border border-line bg-paper p-5 sm:p-7">
          <h2 id="eq" className="text-[1.9rem]">Ask for a quote</h2>
          <div className="mt-4"><EnquiryForm initialKind={initial} /></div>
        </section>
      </div>
    </div>
  );
}
