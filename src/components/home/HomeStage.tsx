"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { stage } from "@/components/three/stage";
import type { StageProduct } from "@/components/three/HomeScene";
import { sound } from "@/lib/sound";
import { SoundToggle } from "./SoundToggle";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const HomeCanvas = dynamic(() => import("@/components/three/HomeScene"), { ssr: false });

type Mode = "pending" | "webgl" | "static";

function detect(): { mode: Mode; quality: 0 | 1 | 2 } {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return { mode: "static", quality: 0 };
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    if (!gl) return { mode: "static", quality: 0 };
  } catch {
    return { mode: "static", quality: 0 };
  }
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return { mode: "static", quality: 0 };
  const cores = nav.hardwareConcurrency ?? 4;
  const mem = nav.deviceMemory ?? 4;
  const small = window.innerWidth < 768;
  let quality: 0 | 1 | 2 = cores <= 4 || mem <= 2 ? 0 : small || cores <= 6 ? 1 : 2;
  // ?quality=0|1|2 forces a level, for checking each tier on any machine
  const forced = new URLSearchParams(window.location.search).get("quality");
  if (forced === "0" || forced === "1" || forced === "2") quality = Number(forced) as 0 | 1 | 2;
  return { mode: "webgl", quality };
}

export function HomeStage({ products, children }: { products: StageProduct[]; children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("pending");
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(true);
  const [progress, setProgress] = useState(0.15);

  useEffect(() => {
    const d = detect();
    stage.quality = d.quality;
    stage.offerAt = 2 + products.length;
    stage.t = 0;
    setMode(d.mode);
    if (d.mode === "webgl") setProgress(0.5);
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => mq.matches && setMode("static");
    mq.addEventListener("change", onChange);
    const onPointer = (e: PointerEvent) => {
      stage.px = (e.clientX / window.innerWidth) * 2 - 1;
      stage.py = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    return () => {
      mq.removeEventListener("change", onChange);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [products.length]);

  useGSAP(
    () => {
      if (mode !== "webgl") return;
      const acts = gsap.utils.toArray<HTMLElement>("[data-act]", root.current);
      acts.forEach((el, i) => {
        const base = Number(el.dataset.act);
        ScrollTrigger.create({
          trigger: el,
          start: i === 0 ? "top top" : "top center",
          end: "bottom center",
          onUpdate: (self) => {
            const prev = stage.t;
            stage.t = base + self.progress;
            sound.cues(prev, stage.t, stage.offerAt);
          },
          onLeave: () => {
            sound.cues(stage.t, base + 1, stage.offerAt);
            stage.t = base + 1;
          },
          onLeaveBack: () => {
            sound.cues(stage.t, base, stage.offerAt);
            stage.t = base;
          },
        });
      });
      // Scroll speed drives the powder rustle.
      ScrollTrigger.create({
        trigger: root.current,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => sound.velocity(self.getVelocity()),
      });
      // Fade the stage out as the shop section slides over it, then stop rendering.
      const end = root.current?.querySelector<HTMLElement>("[data-stage-end]");
      if (end) {
        gsap.fromTo("[data-stage-canvas]", { opacity: 1 }, {
          opacity: 0,
          immediateRender: false,
          ease: "none",
          scrollTrigger: { trigger: end, start: "bottom bottom", end: "bottom top", scrub: true },
        });
        ScrollTrigger.create({
          trigger: end,
          start: "bottom top",
          onEnter: () => {
            setActive(false);
            sound.setStageActive(false);
          },
          onLeaveBack: () => {
            setActive(true);
            sound.setStageActive(true);
          },
        });
      }
      // Copy in each act rises in once as the act arrives: the one orchestrated reveal on the page.
      gsap.utils.toArray<HTMLElement>("[data-reveal]", root.current).forEach((el) => {
        gsap.from(el.children, {
          y: 28,
          opacity: 0,
          duration: 0.9,
          ease: "power3.out",
          stagger: 0.08,
          scrollTrigger: { trigger: el, start: "top 75%", toggleActions: "play none none reverse" },
        });
      });
    },
    { scope: root, dependencies: [mode] },
  );

  return (
    <div ref={root} data-stage={mode} className="stage relative -mt-16 bg-earth pt-16 text-ivory">
      {mode === "webgl" && (
        <div data-stage-canvas className="fixed inset-0 z-0">
          <div className={`h-full w-full transition-opacity duration-1000 ${ready ? "opacity-100" : "opacity-0"}`}>
          <HomeCanvas
            products={products}
            active={active}
            onReady={() => {
              setProgress(1);
              setReady(true);
            }}
          />
          </div>
        </div>
      )}
      {/* legibility scrims over the 3D stage */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[1] grain bg-[linear-gradient(0deg,rgba(40,26,18,0.92)_0%,rgba(40,26,18,0.55)_38%,transparent_62%)] md:bg-[linear-gradient(90deg,rgba(40,26,18,0.9)_0%,rgba(40,26,18,0.5)_38%,transparent_62%)]" data-stage-canvas />
      {mode !== "static" && !ready && (
        <div className="fixed inset-x-0 top-0 z-[45] h-[3px]" role="progressbar" aria-label="Loading the 3D kitchen" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
          <div className="h-full origin-left bg-turmeric transition-transform duration-500" style={{ transform: `scaleX(${progress})` }} />
        </div>
      )}
      {mode === "webgl" && <SoundToggle />}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
