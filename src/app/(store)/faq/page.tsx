import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Questions and answers", alternates: { canonical: "/faq" } };

// Only answers that the current site actually does. Add more once the owner approves the policies.
const FAQ: [string, React.ReactNode][] = [
  ["When is my order made?", "After your order is confirmed. How soon it leaves the kitchen depends on the products and quantities you choose."],
  ["Where do you deliver?", <>Across India. Ghee, podi, masalas and powders go to most PIN codes. Pastes depend on the courier for your PIN code. You can check a PIN code on any product page, and the delivery fee shows at checkout before you pay. Read the <Link className="font-semibold text-leaf underline" href="/policies/shipping">shipping policy</Link>.</>],
  ["What sizes are there?", "Every product comes in 500 g and 1 kg."],
  ["Can I buy ghee and idli podi together?", <>Yes. Pick a size for each on the <Link className="font-semibold text-leaf underline" href="/">home page</Link> and add both. Each is charged at its own price.</>],
  ["Can I cancel?", <>Yes, until your order is dispatched. Use the contact form on your order&rsquo;s tracking page. See <Link className="font-semibold text-leaf underline" href="/policies/refunds">cancellations and refunds</Link>.</>],
  ["Something arrived damaged or wrong. What do I do?", "Open your order's tracking page and tell us what happened. We'll ask for photos, a manager reviews every case, and we tell you the decision."],
  ["Where are the ingredients and shelf life?", "On each product page, under From the label, as soon as the kitchen's approved label details are added."],
  ["Do you do gifts or wholesale?", <>Yes. Ask on the <Link className="font-semibold text-leaf underline" href="/gifting">gifting and wholesale page</Link>.</>],
];

export default function Faq() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-[3rem] leading-none">Questions and answers</h1>
      <div className="rule-brass mt-4" />
      <div className="mt-2">
        {FAQ.map(([q, a]) => (
          <details key={q} className="group border-b border-line py-1">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 font-display text-[1.4rem] font-semibold">
              {q}
              <span aria-hidden="true" className="text-2xl text-brass transition-transform group-open:rotate-45">+</span>
            </summary>
            <div className="pb-4 text-muted">{a}</div>
          </details>
        ))}
      </div>
    </div>
  );
}
