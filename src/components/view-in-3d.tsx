"use client";
// Progressive 3D: the optimized photo renders first (server HTML). Three.js and the model are
// only downloaded when the customer asks for them, and never on WebGL-less devices.
import { useCallback, useEffect, useRef, useState } from "react";

type State = "idle" | "checking" | "loading" | "ready" | "unsupported" | "error";

export const MODEL_URL = "/models/ghee-jar.glb";
const MODEL_KB = 182;

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function slowConnection(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!c && (c.saveData === true || /(^|-)2g$/.test(c.effectiveType ?? ""));
}

export function ViewIn3D({ children, label }: { children: React.ReactNode; label: string }) {
  const [state, setState] = useState<State>("idle");
  const [progress, setProgress] = useState(0);
  const [confirmSlow, setConfirmSlow] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const disposeRef = useRef<null | (() => void)>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    disposeRef.current?.();
    disposeRef.current = null;
    setState("idle");
    setProgress(0);
    requestAnimationFrame(() => openerRef.current?.focus());
  }, []);

  useEffect(() => () => disposeRef.current?.(), []);

  const open = useCallback(async (force = false) => {
    setState("checking");
    if (!hasWebGL()) return setState("unsupported");
    if (!force && slowConnection()) {
      setConfirmSlow(true);
      return setState("idle");
    }
    setConfirmSlow(false);
    setState("loading");
    try {
      const { mountJarScene } = await import("./jar-scene");
      if (!hostRef.current) return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      disposeRef.current = await mountJarScene(hostRef.current, { url: MODEL_URL, reducedMotion: reduced, onProgress: setProgress });
      setState("ready");
      requestAnimationFrame(() => hostRef.current?.querySelector<HTMLElement>("[data-3d-canvas]")?.focus());
    } catch {
      setState("error");
    }
  }, []);

  const show3d = state === "loading" || state === "ready";
  return (
    <div className="relative">
      <div className={show3d ? "invisible" : ""} aria-hidden={show3d}>{children}</div>
      {show3d && (
        <div className="absolute inset-0 overflow-hidden rounded-[2rem] bg-[radial-gradient(ellipse_at_30%_20%,#fff6e3,#ead7b6)]" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}>
          <div ref={hostRef} className="absolute inset-0" />
          {state === "loading" && (
            <div className="absolute inset-0 grid place-items-center" role="status">
              <p className="rounded-full bg-paper/90 px-4 py-2 text-sm font-medium">Loading 3D model… {Math.round(progress * 100)}%</p>
            </div>
          )}
          {state === "ready" && (
            <p id="jar-3d-help" className="pointer-events-none absolute bottom-3 left-3 right-14 rounded-xl bg-paper/90 px-3 py-2 text-xs text-muted">
              Drag or swipe to rotate · pinch or scroll to zoom · keys: ← → ↑ ↓ rotate, + − zoom, R reset, Esc close. <strong>Preview model</strong> — not a scan of the real jar.
            </p>
          )}
          <button type="button" onClick={close} className="absolute right-3 top-3 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-paper/95 font-semibold shadow" aria-label="Close 3D view and show photo">
            ✕
          </button>
        </div>
      )}
      {!show3d && (
        <div className="absolute bottom-3 right-3 flex flex-col items-end gap-2">
          {confirmSlow && (
            <div className="max-w-60 rounded-xl bg-paper p-3 text-sm shadow-lg" role="alert">
              You seem to be on a slow or data-saver connection. The 3D model is about {MODEL_KB} KB plus the viewer.
              <button type="button" className="mt-2 block font-semibold text-brass-deep underline" onClick={() => open(true)}>Load anyway</button>
            </div>
          )}
          {state === "unsupported" && <p className="max-w-60 rounded-xl bg-paper p-3 text-sm shadow-lg" role="alert">3D view isn&rsquo;t supported on this device. Everything else works as normal.</p>}
          {state === "error" && <p className="max-w-60 rounded-xl bg-paper p-3 text-sm shadow-lg" role="alert">The 3D model couldn&rsquo;t load. You can keep shopping as normal.</p>}
          <button ref={openerRef} type="button" onClick={() => open(false)} disabled={state === "checking"} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-paper/95 px-4 text-sm font-semibold shadow-md backdrop-blur hover:bg-white" aria-label={`View in 3D: ${label}`} data-testid="view-3d">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z" /><path d="m3 7 9 5 9-5M12 12v10" /></svg>
            View in 3D
          </button>
        </div>
      )}
    </div>
  );
}
