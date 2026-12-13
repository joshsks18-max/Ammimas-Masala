// DRAFT policies — placeholders for the owner (and ideally a lawyer) to review before launch.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSettings } from "@/lib/catalog";

const POLICIES: Record<string, { title: string; body: (c: { phone: string; email: string }) => string[] }> = {
  shipping: {
    title: "Shipping & pickup",
    body: () => [
      "We deliver across India to PIN codes our courier partners accept. Your delivery fee and estimated delivery window are shown at checkout before you pay.",
      "Food is prepared after your order is confirmed. How soon it is dispatched depends on the products and quantities you order.",
      "Pastes and ghee are sent only on routes we have checked for that product. If no checked route covers your PIN code, we review the order by hand and contact you before dispatch.",
      "Pickup is available in Chennai during kitchen hours. Please bring your order number.",
    ],
  },
  refunds: {
    title: "Cancellations & refunds",
    body: (c) => [
      "You can cancel an order until it is dispatched.",
      "Because our products are food, we can't accept returns of opened items. If something arrives damaged, incorrect or spoiled, tell us from your order's tracking page with a description, and we'll ask for photos. A manager reviews every case, records the decision and tells you the outcome. Refunds are never automatic.",
      "If we can't fulfil a paid order, we refund the full amount to your original payment method.",
      `Contact: ${c.phone}, ${c.email}`,
    ],
  },
  privacy: {
    title: "Privacy",
    body: (c) => [
      "We collect your name, phone number, email and delivery address only to fulfil and support your order. We share your address and phone number with our courier for delivery.",
      "Payments are processed by Razorpay. We never see or store your card, RuPay, UPI or bank details.",
      "This site does not use advertising or analytics trackers. Your private order-tracking link is only shown to you and emailed to you.",
      "Under India's Digital Personal Data Protection Act, 2023 you can ask us to access, correct or delete your data: " + c.email,
    ],
  },
  terms: {
    title: "Terms of sale",
    body: () => [
      "Prices are in Indian Rupees (₹). The price charged is the one shown in the order summary at the time of payment.",
      "An order is confirmed only once payment is verified. Product photographs are illustrative.",
      "Allergen information marked “Not confirmed yet” has not been confirmed. Please contact us before ordering if you have an allergy.",
    ],
  },
};

export function generateStaticParams() {
  return Object.keys(POLICIES).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = POLICIES[(await params).slug];
  return p ? { title: p.title, alternates: { canonical: `/policies/${(await params).slug}` } } : {};
}

export default async function Policy({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = POLICIES[slug];
  if (!p) notFound();
  const s = await getSettings();
  return (
    <article className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-4xl font-semibold">{p.title}</h1>
      {!s.contentApprovedAt && <p className="mt-3 rounded-xl bg-brass-soft p-3 text-sm"><strong>Draft</strong> — awaiting review by Ammima&rsquo;s Masala before launch.</p>}
      {p.body({ phone: s.contactPhone, email: s.contactEmail }).map((t, i) => <p key={i} className="mt-4 text-lg leading-relaxed">{t}</p>)}
    </article>
  );
}
