"use client";

import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { Bounds, Center, ContactShadows, Environment, Lightformer, MeshReflectorMaterial, OrbitControls, useGLTF } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { PRODUCT_THEME } from "@/lib/site";
import { Jar, JAR_HEIGHT } from "./Jar";
import { ensureFonts, grainTexture, makeLabelMaterialMap, makeLabelTexture } from "./labelTexture";
import { CinematicFX } from "./CinematicFX";
import { BURST_PALETTE, SpiceBurst } from "./SpiceBurst";
import { Swarm } from "./Swarm";
import { useIngredientSets } from "./ingredients";

useGLTF.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/");

const CONTENT: Record<string, "ghee" | "paste" | "powder"> = {
  "homemade-ghee": "ghee",
  "ginger-garlic-paste": "paste",
  "green-chilli-coriander-ginger-garlic-paste": "paste",
};

/** "poster": the dramatic spice-explosion scene (product pages, product images). "studio": jar alone on transparent. */
export type ViewerMode = "poster" | "studio";

function useLabels(slug: string, name: string, sizeText: string, freeText: string) {
  const [tex, setTex] = useState<{ main: THREE.Texture; mainMat: THREE.Texture; free: THREE.Texture; freeMat: THREE.Texture; grain: THREE.Texture } | null>(null);
  useEffect(() => {
    let alive = true;
    ensureFonts().then(() => {
      if (!alive) return;
      const th = PRODUCT_THEME[slug] ?? PRODUCT_THEME["signature-chilli-powder"];
      setTex({
        main: makeLabelTexture({ name, slug, sizeText }, 2048),
        mainMat: makeLabelMaterialMap({ name, slug, sizeText }, 1024),
        free: makeLabelTexture({ name, slug, sizeText: freeText }, 1536),
        freeMat: makeLabelMaterialMap({ name, slug, sizeText: freeText }, 768),
        grain: grainTexture(th.fill, th.fillDeep),
      });
    });
    return () => {
      alive = false;
    };
  }, [slug, name, sizeText, freeText]);
  return tex;
}

function MockJars({ slug, name, sizeText, showFree, freeText, hq }: { slug: string; name: string; sizeText: string; showFree: boolean; freeText: string; hq: boolean }) {
  const tex = useLabels(slug, name, sizeText, freeText);
  const free = useRef<THREE.Group>(null);
  const main = useRef<THREE.Group>(null);
  const th = PRODUCT_THEME[slug] ?? PRODUCT_THEME["signature-chilli-powder"];
  const content = CONTENT[slug] ?? "powder";
  useFrame((_, dt) => {
    const k = Math.min(1, dt * 5);
    if (free.current) {
      const s = THREE.MathUtils.lerp(free.current.scale.x, (showFree ? 1 : 0) * 0.5, k);
      free.current.scale.setScalar(Math.max(0.0001, s));
      free.current.visible = s > 0.01;
      free.current.position.x = THREE.MathUtils.lerp(free.current.position.x, showFree ? 0.95 : 2.6, k);
    }
    if (main.current) main.current.position.x = THREE.MathUtils.lerp(main.current.position.x, showFree ? -0.6 : 0, k);
  });
  if (!tex) return null;
  const fillMap = content === "ghee" ? null : tex.grain;
  const fillColor = content === "ghee" ? th.fill : "#fff";
  return (
    <group position={[0, -JAR_HEIGHT / 2, 0]}>
      <group ref={main} rotation={[0, -0.12, 0]}>
        <Jar label={tex.main} labelMaterial={tex.mainMat} fillMap={fillMap} fillColor={fillColor} content={content} hq={hq} />
      </group>
      <group ref={free} position={[2.6, 0, 0.45]} scale={0.0001} rotation={[0, -0.45, 0]}>
        <Jar label={tex.free} labelMaterial={tex.freeMat} fillMap={fillMap} fillColor={fillColor} content={content} hq={hq} />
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

function PosterStage({ slug }: { slug: string }) {
  const sets = useIngredientSets(2);
  const center = useRef(new THREE.Vector3(0, 0.2, -0.3));
  const ingredient = PRODUCT_THEME[slug]?.ingredient ?? "chilli";
  return (
    <>
      <SpiceBurst slug={slug} count={17000} floorY={-JAR_HEIGHT / 2 + 0.01} seed={3} />
      <Swarm groups={sets.byIngredient[ingredient]} seed={17} center={center} radius={[1.3, 2.4]} height={[-0.3, 2.2]} visibility={() => 1} clearFront />
      {/* glossy black floor that reflects the jar and the powder */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -JAR_HEIGHT / 2, 0]}>
        <planeGeometry args={[30, 30]} />
        <MeshReflectorMaterial
          blur={[300, 80]}
          resolution={1024}
          mixBlur={0.8}
          mixStrength={2.2}
          roughness={0.85}
          depthScale={0.6}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color="#0a0605"
          metalness={0.6}
        />
      </mesh>
    </>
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
  mode = "poster",
}: {
  slug: string;
  name: string;
  modelUrl?: string | null;
  sizeText: string;
  showFree: boolean;
  freeText: string;
  capture?: boolean;
  mode?: ViewerMode;
}) {
  const [interacted, setInteracted] = useState(false);
  const poster = mode === "poster";
  // Full cinematic finish for renders and capable devices; lighter finish elsewhere.
  const [fx] = useState<0 | 1 | 2>(() => {
    if (!poster) return 0;
    if (capture) return 2;
    if (typeof navigator === "undefined") return 1;
    const nav = navigator as Navigator & { deviceMemory?: number };
    return (nav.hardwareConcurrency ?? 4) > 6 && (nav.deviceMemory ?? 8) >= 4 && window.innerWidth >= 768 ? 2 : 1;
  });
  const focus = useRef(new THREE.Vector3(0, -0.1, 0));
  const glow = (BURST_PALETTE[slug] ?? BURST_PALETTE["signature-chilli-powder"]).glow;
  return (
    <Canvas
      dpr={[1, 2]}
      camera={poster ? { position: [0, 0.5, 6.7], fov: 34 } : { position: [0, 0.5, capture ? 5.1 : 6.2], fov: 32 }}
      gl={{ alpha: !poster, antialias: true, preserveDrawingBuffer: capture }}
      onCreated={({ gl, camera }) => {
        // with the cinematic pass on, its ToneMapping effect does the tone mapping
        gl.toneMapping = fx ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = poster ? 1.1 : 1;
        if (poster) {
          gl.setClearColor("#090605", 1);
          camera.lookAt(0, 0.45, 0);
        } else gl.setClearColor(0x000000, 0);
      }}
      onPointerDown={() => setInteracted(true)}
    >
      {poster && <fog attach="fog" args={["#090605", 9, 18]} />}
      <ambientLight intensity={poster ? 0.25 : 0.5} />
      <directionalLight position={[-3, 5, 6]} intensity={poster ? 2.8 : 2.4} color="#fff0dc" />
      {poster ? (
        <>
          <pointLight position={[-2.6, 1.2, -1.2]} intensity={32} distance={10} color={glow} />
          <pointLight position={[2.6, 1.6, -1.2]} intensity={32} distance={10} color={glow} />
          <spotLight position={[0, 6, 3]} angle={0.5} penumbra={0.8} intensity={60} color="#ffe2b8" />
        </>
      ) : (
        <directionalLight position={[4, 2, -3]} intensity={1.2} color="#c8b6e2" />
      )}
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={3} position={[-3, 3, 4]} scale={[4, 2, 1]} color="#fff4e6" />
        <Lightformer form="rect" intensity={2} position={[4, 1, 2]} scale={[2, 4, 1]} color="#ffffff" />
        <Lightformer form="ring" intensity={poster ? 3 : 1.5} position={[0, 4, -4]} scale={3} color={poster ? glow : "#c8b6e2"} />
        {poster && <Lightformer form="rect" intensity={2.5} position={[0, -1, -4]} scale={[8, 2, 1]} color={glow} />}
      </Environment>
      <Suspense fallback={null}>
        {modelUrl ? <UploadedModel url={modelUrl} /> : <MockJars slug={slug} name={name} sizeText={sizeText} showFree={showFree} freeText={freeText} hq={poster && fx === 2} />}
        {poster && <PosterStage slug={slug} />}
      </Suspense>
      {poster && <CinematicFX level={fx} focus={focus} bokeh={capture ? 2 : 2} grain={capture ? 0.03 : 0.045} />}
      {!poster && <ContactShadows position={[0, -JAR_HEIGHT / 2 - 0.01, 0]} opacity={0.35} scale={7} blur={2.6} far={2} color="#3b2948" />}
      {!capture && (
        <OrbitControls
          enablePan={false}
          enableZoom={false}
          minPolarAngle={Math.PI * 0.36}
          maxPolarAngle={Math.PI * 0.52}
          minAzimuthAngle={poster ? -Math.PI / 3 : -Infinity}
          maxAzimuthAngle={poster ? Math.PI / 3 : Infinity}
          autoRotate={!interacted && !poster}
          autoRotateSpeed={1.2}
          target={poster ? [0, 0.45, 0] : [0, 0, 0]}
        />
      )}
    </Canvas>
  );
}
