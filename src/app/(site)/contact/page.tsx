import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/site";
import { getSettings } from "@/lib/settings";
import { ContactForm } from "./ContactForm";

export const metadata: Metadata = {
  title: "Contact Us",
  description: "Call, WhatsApp, email or message Ammima's Masala in Chennai about orders, delivery and products.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage() {
  const settings = await getSettings();
  const faqs = [
    {
      q: "Do you deliver outside Chennai?",
      a: "Yes. We deliver across India by courier. Use the PIN code check on any product page to see whether couriers reach your area.",
    },
    {
      q: `How does the ${settings.offer.label} offer work?`,
      a: `Every ${settings.offer.eligibleSize} pack you buy includes ${settings.offer.freeGrams}g more of the same product at no cost. Buy two ${settings.offer.eligibleSize} packs and you get ${settings.offer.freeGrams * 2}g free. The free quantity is shown in your cart and on your order.`,
    },
    {
      q: "How can I pay?",
      a: `Online by UPI, credit or debit card, or net banking, through Razorpay${settings.payments.codEnabled ? ", or in cash on delivery" : ""}. We never see or store your card details.`,
    },
    { q: "How do I track my order?", a: "Use the Track an order page with your order ID and the mobile number you used at checkout." },
    { q: "How should I store the products?", a: "Storage instructions and shelf life are on each product page." },
    { q: "Can I cancel or return an order?", a: "See our cancellation and refund policies, or message us with your order ID and we'll help." },
  ];
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
  return (
    <div className="wrap pb-24 pt-12 sm:pt-16">
      <h1 className="text-5xl sm:text-6xl">Talk to us</h1>
      <p className="mt-4 max-w-xl text-lg text-ink-soft">Questions about an order, a product or bulk buying? Call, WhatsApp, email, or send a message below.</p>

      <div className="mt-12 grid gap-10 lg:grid-cols-[22rem_1fr]">
        <aside className="grid content-start gap-6 rounded-3xl bg-plum-deep p-8 text-white">
          <div>
            <p className="font-display text-3xl">Ammima&rsquo;s Masala</p>
            <p className="mt-1 text-lavender-soft">{SITE.city}</p>
          </div>
          <ul className="grid gap-3">
            <li>
              <a href={SITE.phoneHref} className="btn w-full bg-lavender text-plum-deep hover:bg-white">
                Call {SITE.phone}
              </a>
            </li>
            <li>
              <a href={SITE.whatsappHref} target="_blank" rel="noopener noreferrer" className="btn w-full border border-white/30 hover:bg-white/10">
                WhatsApp us
              </a>
            </li>
            <li>
              <a href={`mailto:${SITE.email}`} className="btn w-full border border-white/30 hover:bg-white/10">
                Email {SITE.email}
              </a>
            </li>
            <li>
              <a href={SITE.instagram} target="_blank" rel="noopener noreferrer" className="btn w-full border border-white/30 hover:bg-white/10">
                Instagram {SITE.instagramHandle}
              </a>
            </li>
          </ul>
        </aside>
        <ContactForm />
      </div>

      <section className="mt-24 max-w-3xl" aria-labelledby="faq">
        <h2 id="faq" className="text-4xl sm:text-5xl">
          Questions people ask
        </h2>
        <div className="mt-8 divide-y divide-mauve/30 rounded-3xl bg-white px-6">
          {faqs.map((f) => (
            <details key={f.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                {f.q}
                <span className="text-xl text-plum transition-transform group-open:rotate-45" aria-hidden="true">
                  +
                </span>
              </summary>
              <p className="mt-3 leading-relaxed text-ink-soft">{f.a}</p>
            </details>
          ))}
        </div>
        <p className="mt-6 text-sm text-ink-soft">
          Read the <Link href="/policies/shipping-policy" className="underline">shipping</Link>, <Link href="/policies/cancellation-policy" className="underline">cancellation</Link> and{" "}
          <Link href="/policies/return-and-refund-policy" className="underline">refund</Link> policies.
        </p>
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
    </div>
  );
}
