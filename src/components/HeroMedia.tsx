"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SceneController } from "./three-scene";

type Phase = "idle" | "loading" | "ready" | "unsupported" | "error" | "confirm-slow";

function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}
function slowConnection(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!c && (c.saveData === true || ["slow-2g", "2g", "3g"].includes(c.effectiveType ?? ""));
}

/**
 * Shows the optimized still photo immediately. "View in 3D" lazily loads three.js and a procedurally generated
 * preview model. Ordering never depends on this component.
 */
export function HeroMedia({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctrl = useRef<SceneController | null>(null);
  const openBtn = useRef<HTMLButtonElement>(null);
  const open = phase !== "idle";

  const start = useCallback(async (force = false) => {
    if (!webglAvailable()) { setPhase("unsupported"); return; }
    if (!force && slowConnection()) { setPhase("confirm-slow"); return; }
    setPhase("loading");
    try {
      const mod = await import("./three-scene");
      // wait a frame for the canvas to mount
      await new Promise((r) => requestAnimationFrame(r));
      if (!canvasRef.current) return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      ctrl.current = mod.mountScene(canvasRef.current, { autoRotate: !reduced });
      setPhase("ready");
      canvasRef.current.focus();
    } catch { setPhase("error"); }
  }, []);

  const close = useCallback(() => {
    ctrl.current?.dispose(); ctrl.current = null; setPhase("idle");
    requestAnimationFrame(() => openBtn.current?.focus());
  }, []);
  useEffect(() => () => ctrl.current?.dispose(), []);

  const onKey = (e: React.KeyboardEvent) => {
    const c = ctrl.current; if (!c) return;
    const step = e.shiftKey ? 0.35 : 0.12;
    const map: Record<string, () => void> = {
      ArrowLeft: () => c.rotate(-step, 0), ArrowRight: () => c.rotate(step, 0),
      ArrowUp: () => c.rotate(0, -step), ArrowDown: () => c.rotate(0, step),
      "+": () => c.zoom(-0.6), "=": () => c.zoom(-0.6), "-": () => c.zoom(0.6), _: () => c.zoom(0.6),
      r: () => c.reset(), R: () => c.reset(), Escape: close,
    };
    if (map[e.key]) { e.preventDefault(); map[e.key](); }
  };

  return (
    <div className="hero-media">
      <div className="frame">
        {children}
        <span className="hero-badge">Signature Chilli Powder · Homemade Ghee · Curry Masala</span>
        {!open && (
          <button ref={openBtn} type="button" className="view3d-btn" onClick={() => start()} aria-haspopup="dialog">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 2 3 7v10l9 5 9-5V7z" /><path d="M3 7l9 5 9-5M12 12v10" /></svg>
            View in 3D
          </button>
        )}
        {open && (
          <div className="viewer3d" role="dialog" aria-modal="false" aria-label="3D preview of Signature Chilli Powder">
            <canvas ref={canvasRef} tabIndex={0} onKeyDown={onKey}
              aria-label="Interactive 3D preview. Drag or use arrow keys to rotate, plus and minus to zoom, R to reset, Escape to close."
              aria-describedby="viewer3d-note" />
            {phase === "loading" && <div className="viewer3d-status" role="status"><span><span className="spinner" aria-hidden="true" /> Loading 3D preview…</span></div>}
            {phase === "unsupported" && <div className="viewer3d-status" role="alert"><p>3D view isn&apos;t supported on this device or browser.<br />The photo shows the real products — ordering works as normal.</p></div>}
            {phase === "error" && <div className="viewer3d-status" role="alert"><p>The 3D preview couldn&apos;t load. You can keep ordering — nothing else is affected.</p></div>}
            {phase === "confirm-slow" && (
              <div className="viewer3d-status" role="alert">
                <div><p>You seem to be on a slow or data-saver connection. The 3D preview downloads about 140 KB.</p>
                  <button type="button" className="btn btn-primary" onClick={() => start(true)}>Load it anyway</button></div>
              </div>
            )}
            <div className="viewer3d-ui">
              <p className="viewer3d-note" id="viewer3d-note">Preview model — a computer-generated stand-in, not a scan of our product.</p>
              <div className="viewer3d-controls">
                {phase === "ready" && <>
                  <button type="button" className="icon-btn" onClick={() => ctrl.current?.zoom(-0.6)} aria-label="Zoom in">+</button>
                  <button type="button" className="icon-btn" onClick={() => ctrl.current?.zoom(0.6)} aria-label="Zoom out">−</button>
                  <button type="button" className="icon-btn" onClick={() => ctrl.current?.reset()} aria-label="Reset view">⟲</button>
                </>}
                <button type="button" className="icon-btn" onClick={close} aria-label="Close 3D view">✕</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
