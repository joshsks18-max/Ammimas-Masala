"use client";

import Script from "next/script";
import Link from "next/link";
import { useEffect, useState } from "react";

type Choice = { analytics: boolean; marketing: boolean; at: string };
const KEY = "am_consent_v1";
const EVT = "am-consent-change";

export function readConsent(): Choice | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Choice) : null;
  } catch {
    return null;
  }
}

export function saveConsent(c: Omit<Choice, "at">) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...c, at: new Date().toISOString() }));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVT));
}

export function useConsent() {
  const [c, setC] = useState<Choice | null | undefined>(undefined);
  useEffect(() => {
    setC(readConsent());
    const on = () => setC(readConsent());
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  return c;
}

export function ConsentBanner() {
  const c = useConsent();
  if (c !== null) return null; // undefined = not read yet, object = already chosen
  return (
    <div role="region" aria-label="Cookie consent" className="fixed inset-x-3 bottom-3 z-[55] mx-auto max-w-2xl rounded-2xl bg-ink p-5 text-mist shadow-2xl sm:bottom-5">
      <p className="text-sm leading-relaxed">
        We use cookies for analytics and ads measurement only if you allow them. The cart and checkout work either way.{" "}
        <Link href="/policies/privacy-policy" className="underline underline-offset-4">Privacy Policy</Link>
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn bg-lavender text-plum-deep hover:bg-white" onClick={() => saveConsent({ analytics: true, marketing: true })}>
          Allow all
        </button>
        <button className="btn border border-mist/40 text-mist hover:bg-white/10" onClick={() => saveConsent({ analytics: true, marketing: false })}>
          Analytics only
        </button>
        <button className="btn text-mist underline-offset-4 hover:underline" onClick={() => saveConsent({ analytics: false, marketing: false })}>
          Decline
        </button>
      </div>
    </div>
  );
}

/** Loads GA4 and Meta Pixel only after the visitor consents. */
export function AnalyticsTags() {
  const c = useConsent();
  const ga = process.env.NEXT_PUBLIC_GA_ID;
  const pixel = process.env.NEXT_PUBLIC_META_PIXEL_ID;
  return (
    <>
      {c?.analytics && ga && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${ga}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}window.gtag=gtag;gtag('js',new Date());gtag('config','${ga}');`}
          </Script>
        </>
      )}
      {c?.marketing && pixel && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixel}');fbq('track','PageView');`}
        </Script>
      )}
    </>
  );
}
