"use client";

import dynamic from "next/dynamic";

const Viewer = dynamic(() => import("@/components/three/ProductViewer"), { ssr: false });

export function MockupCapture({ slug, name, mode }: { slug: string; name: string; mode: "poster" | "studio" }) {
  const size = mode === "poster" ? { width: 1024, height: 1280 } : { width: 1000, height: 1000 };
  return (
    <div id="capture" style={{ ...size, background: "transparent" }}>
      <Viewer slug={slug} name={name} sizeText="" showFree={false} freeText="" capture mode={mode} />
    </div>
  );
}
