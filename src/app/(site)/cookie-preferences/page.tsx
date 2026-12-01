"use client";

import { useEffect, useState } from "react";
import { readConsent, saveConsent } from "@/components/site/Consent";

export default function CookiePreferences() {
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const c = readConsent();
    setAnalytics(Boolean(c?.analytics));
    setMarketing(Boolean(c?.marketing));
  }, []);
  return (
    <div className="wrap max-w-2xl pb-24 pt-12 sm:pt-16">
      <h1 className="text-5xl">Cookie preferences</h1>
      <p className="mt-4 text-ink-soft">The cart, checkout and order tracking work without any of these.</p>
      <form
        className="mt-10 grid gap-5 rounded-3xl bg-white p-8"
        onSubmit={(e) => {
          e.preventDefault();
          saveConsent({ analytics, marketing });
          setSaved(true);
          // Tags that already loaded stay until the page reloads.
          setTimeout(() => window.location.reload(), 600);
        }}
      >
        <label className="flex items-start gap-3">
          <input type="checkbox" className="mt-1 h-5 w-5 accent-plum" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} />
          <span>
            <span className="block font-semibold">Analytics (Google Analytics 4)</span>
            <span className="text-sm text-ink-soft">Helps us see which pages and products people use.</span>
          </span>
        </label>
        <label className="flex items-start gap-3">
          <input type="checkbox" className="mt-1 h-5 w-5 accent-plum" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
          <span>
            <span className="block font-semibold">Advertising measurement (Meta Pixel)</span>
            <span className="text-sm text-ink-soft">Measures whether our Instagram and Facebook ads lead to orders.</span>
          </span>
        </label>
        <button className="btn btn-primary justify-self-start">Save preferences</button>
        <p aria-live="polite" className="text-sm text-coriander">
          {saved ? "Preferences saved." : ""}
        </p>
      </form>
    </div>
  );
}
