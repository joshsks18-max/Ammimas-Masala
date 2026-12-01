"use client";

import dynamic from "next/dynamic";

const Viewer = dynamic(() => import("@/components/three/ProductViewer"), { ssr: false });

export function MockupCapture({ slug, name }: { slug: string; name: string }) {
  return (
    <div id="capture" style={{ width: 1000, height: 1000, background: "transparent" }}>
      <Viewer slug={slug} name={name} sizeText="" showFree={false} freeText="" capture />
    </div>
  );
}
