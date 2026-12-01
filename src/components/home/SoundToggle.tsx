"use client";

import { useEffect, useState } from "react";
import { readSoundPref, saveSoundPref, sound } from "@/lib/sound";

/**
 * Sound on/off for the homepage stage. Off until the visitor chooses; the choice is remembered.
 * Browsers only start audio after a gesture, so a remembered "on" waits for the first tap, click or key.
 */
export function SoundToggle() {
  const [on, setOn] = useState(false);
  const [asked, setAsked] = useState(true);
  const [scrolled, setScrolled] = useState(false);

  // the hint belongs to the hero; once the story starts, only the button stays
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 240);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem("am_sound");
    } catch {
      stored = null;
    }
    setAsked(stored !== null);
    if (!readSoundPref()) return;
    const start = () => {
      sound.enable().then(() => setOn(true)).catch(() => undefined);
      remove();
    };
    const remove = () => ["pointerdown", "keydown", "touchend"].forEach((e) => window.removeEventListener(e, start));
    ["pointerdown", "keydown", "touchend"].forEach((e) => window.addEventListener(e, start, { once: true, passive: true }));
    return remove;
  }, []);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) sound.disable();
      else if (readSoundPref() && on) sound.enable().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [on]);

  // leaving the homepage silences the stage
  useEffect(() => () => sound.disable(), []);

  const toggle = async () => {
    const next = !on;
    setAsked(true);
    saveSoundPref(next);
    if (next) {
      try {
        await sound.enable();
        sound.whoosh(1);
      } catch {
        return;
      }
    } else sound.disable();
    setOn(next);
  };

  return (
    <div className="fixed bottom-5 left-5 z-40 flex items-center gap-3">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={on}
        aria-label={on ? "Turn sound off" : "Turn sound on"}
        className="group grid h-12 w-12 place-items-center rounded-full border border-ivory/25 bg-earth/70 text-ivory shadow-lg shadow-black/30 backdrop-blur-md transition-colors hover:border-turmeric hover:text-turmeric"
      >
        {on ? (
          <span className="flex h-4 items-end gap-[3px]" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="sound-bar w-[3px] rounded-full bg-current" style={{ animationDelay: `${i * 0.14}s` }} />
            ))}
          </span>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
            <path d="M16 9.5l5 5M21 9.5l-5 5" />
          </svg>
        )}
      </button>
      {!asked && !on && !scrolled && (
        <button type="button" onClick={toggle} className="rounded-full bg-earth/70 px-3 py-1.5 text-xs font-semibold text-ivory/85 backdrop-blur-md hover:text-turmeric">
          Turn on sound for the full experience
        </button>
      )}
    </div>
  );
}
