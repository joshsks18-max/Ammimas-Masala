"use client";
import { useEffect, useState } from "react";

/** One polite live region for the whole app — screen readers hear cart updates and status changes. */
const EVT = "am:announce";
export function announce(message: string) {
  window.dispatchEvent(new CustomEvent(EVT, { detail: message }));
}
export function Announcer() {
  const [msg, setMsg] = useState("");
  useEffect(() => {
    const h = (e: Event) => {
      setMsg("");
      // Re-set after a tick so repeating the same message is still announced.
      setTimeout(() => setMsg((e as CustomEvent<string>).detail), 50);
    };
    window.addEventListener(EVT, h);
    return () => window.removeEventListener(EVT, h);
  }, []);
  return <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{msg}</div>;
}
