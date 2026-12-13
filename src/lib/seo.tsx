import { env } from "./env";
import type { StoreSettings } from "@prisma/client";
import { DAYS, type WeeklyHours } from "./hours";

export const abs = (p: string) => new URL(p, env().APP_URL).toString();

/** LocalBusiness data limited to details verified from the owner's own channels. */
export function localBusinessJsonLd(s: StoreSettings, priceRange: string) {
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": abs("/#business"),
    name: "Ammima's Masala",
    description: "Ghee, curry leaf idli podi, masalas and pastes from a Chennai kitchen, prepared after you order and delivered across India.",
    url: abs("/"),
    image: abs("/images/og/home.jpg"),
    logo: abs("/icon.svg"),
    telephone: s.contactPhone.replace(/\s/g, ""),
    email: s.contactEmail,
    priceRange,
    currenciesAccepted: "INR",
    address: { "@type": "PostalAddress", addressLocality: "Chennai", addressRegion: "Tamil Nadu", addressCountry: "IN" },
    areaServed: { "@type": "Country", name: "India" },
    sameAs: ["https://www.instagram.com/ammimas_masala/"],
  };
  // Opening hours are published only once the owner has approved them (sample until then).
  if (s.contentApprovedAt) {
    const map: Record<string, string> = { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" };
    const wh = s.weeklyHours as WeeklyHours;
    data.openingHoursSpecification = DAYS.flatMap((d) => (wh[d] ?? []).map(([o, c]) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: map[d], opens: o, closes: c })));
  }
  return data;
}

export function JsonLd({ data }: { data: unknown }) {
  // JSON.stringify + escaping "<" prevents breaking out of the script element.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
