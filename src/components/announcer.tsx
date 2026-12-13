"use client";
// Polite live region for screen-reader announcements (cart updates, checkout status).
import { useEffect, useState } from "react";

const EVENT = "am:announce";
export function announce(message: string) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: message }));
}

export function Announcer() {
  const [msg, setMsg] = useState("");
  useEffect(() => {
    const h = (e: Event) => {
      setMsg("");
      // Re-set on next frame so identical consecutive messages are still announced.
      requestAnimationFrame(() => setMsg((e as CustomEvent<string>).detail));
    };
    window.addEventListener(EVENT, h);
    return () => window.removeEventListener(EVENT, h);
  }, []);
  return (
    <div role="status" aria-live="polite" aria-atomic="true" className="sr-only" data-testid="announcer">
      {msg}
    </div>
  );
}
