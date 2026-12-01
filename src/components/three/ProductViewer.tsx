"use client";

import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { Bounds, Center, ContactShadows, Environment, Lightformer, OrbitControls, useGLTF } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { PRODUCT_THEME } from "@/lib/site";
import { Jar, JAR_HEIGHT } from "./Jar";
import { ensureFonts, grainTexture, makeLabelTexture } from "./labelTexture";

useGLTF.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/");

const CONTENT: Record<string, "ghee" | "paste" | "powder"> = {
  "homemade-ghee": "ghee",
  "ginger-garlic-paste": "paste",
  "green-chilli-coriander-ginger-garlic-paste": "paste",
};

function useLabels(slug: string, name: string, sizeText: string, freeText: string) {
  const [tex, setTex] = useState<{ main: THREE.Texture; free: THREE.Texture; grain: THREE.Texture } | null>(null);
  useEffect(() => {
    let alive = true;
    ensureFonts().then(() => {
      if (!alive) return;
      const th = PRODUCT_THEME[slug] ?? PRODUCT_THEME["signature-chilli-powder"];
      const accent = slug.includes("green") ? "#294d35" : "#a62020";
      setTex({
        main: makeLabelTexture({ name, labelColor: th.label, accent, sizeText }, 1536),
        free: makeLabelTexture({ name, labelColor: th.label, accent, sizeText: freeText }, 1024),
        grain: grainTexture(th.fill, th.fillDeep),
      });
    });
    return () => {
      alive = false;
    };
  }, [slug, name, sizeText, freeText]);
  return tex;
}

function MockJars({ slug, name, sizeText, showFree, freeText }: { slug: string; name: string; sizeText: string; showFree: boolean; freeText: string }) {
  const tex = useLabels(slug, name, sizeText, freeText);
  const free = useRef<THREE.Group>(null);
  const main = useRef<THREE.Group>(null);
  const th = PRODUCT_THEME[slug] ?? PRODUCT_THEME["signature-chilli-powder"];
  const content = CONTENT[slug] ?? "powder";
  useFrame((_, dt) => {
    const k = Math.min(1, dt * 5);
    if (free.current) {
      const target = showFree ? 1 : 0;
      const s = THREE.MathUtils.lerp(free.current.scale.x, target * 0.55, k);
      free.current.scale.setScalar(Math.max(0.0001, s));
      free.current.visible = s > 0.01;
      free.current.position.x = THREE.MathUtils.lerp(free.current.position.x, showFree ? 1.15 : 2.4, k);
    }
    if (main.current) main.current.position.x = THREE.MathUtils.lerp(main.current.position.x, showFree ? -0.35 : 0, k);
  });
  if (!tex) return null;
  return (
    <group position={[0, -JAR_HEIGHT / 2, 0]}>
      <group ref={main}>
        <Jar label={tex.main} fillMap={content === "ghee" ? null : tex.grain} fillColor={content === "ghee" ? th.fill : "#fff"} content={content} />
      </group>
      <group ref={free} position={[2.4, 0, 0.35]} scale={0.0001} rotation={[0, -0.5, 0]}>
        <Jar label={tex.free} fillMap={content === "ghee" ? null : tex.grain} fillColor={content === "ghee" ? th.fill : "#fff"} content={content} />
      </group>
    </group>
  );
}

function UploadedModel({ url }: { url: string }) {
  const { scene } = useGLTF(url);
  const clone = useMemo(() => scene.clone(true), [scene]);
  return (
    <Bounds fit clip observe margin={1.15}>
      <Center>
        <primitive object={clone} />
      </Center>
    </Bounds>
  );
}

export default function ProductViewer({
  slug,
  name,
  modelUrl,
  sizeText,
  showFree,
  freeText,
  capture = false,
}: {
  slug: string;
  name: string;
  modelUrl?: string | null;
  sizeText: string;
  showFree: boolean;
  freeText: string;
  capture?: boolean;
}) {
  const [interacted, setInteracted] = useState(false);
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0.5, capture ? 5.1 : 6.2], fov: 32 }}
      gl={{ alpha: true, antialias: true, preserveDrawingBuffer: capture }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.setClearColor(0x000000, 0);
      }}
      onPointerDown={() => setInteracted(true)}
    >
      <ambientLight intensity={0.5} />
      <directionalLight position={[-4, 5, 5]} intensity={2.4} color="#fff0dc" />
      <directionalLight position={[4, 2, -3]} intensity={1.2} color="#c8b6e2" />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={3} position={[-3, 3, 4]} scale={[4, 2, 1]} color="#fff4e6" />
        <Lightformer form="rect" intensity={1.5} position={[4, 1, 2]} scale={[2, 4, 1]} color="#ffffff" />
        <Lightformer form="ring" intensity={1.5} position={[0, 4, -4]} scale={3} color="#c8b6e2" />
      </Environment>
      <Suspense fallback={null}>
        {modelUrl ? <UploadedModel url={modelUrl} /> : <MockJars slug={slug} name={name} sizeText={sizeText} showFree={showFree} freeText={freeText} />}
      </Suspense>
      <ContactShadows position={[0, -JAR_HEIGHT / 2 - 0.01, 0]} opacity={0.35} scale={7} blur={2.6} far={2} color="#3b2948" />
      {!capture && (
        <OrbitControls
          enablePan={false}
          enableZoom={false}
          minPolarAngle={Math.PI * 0.3}
          maxPolarAngle={Math.PI * 0.55}
          autoRotate={!interacted}
          autoRotateSpeed={1.2}
          target={[0, 0, 0]}
        />
      )}
    </Canvas>
  );
}
