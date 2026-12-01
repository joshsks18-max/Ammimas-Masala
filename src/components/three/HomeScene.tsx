"use client";

import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import { PRODUCT_THEME } from "@/lib/site";
import { Jar, type JarContent } from "./Jar";
import { Swarm } from "./Swarm";
import { Dust, PowderVortex } from "./Particles";
import { ensureFonts, grainTexture, makeLabelMaterialMap, makeLabelTexture } from "./labelTexture";
import { CinematicFX } from "./CinematicFX";
import { useIngredientSets } from "./ingredients";
import { SpiceBurst } from "./SpiceBurst";
import { ACT, lerp, smooth, stage } from "./stage";

export type StageProduct = { slug: string; name: string };

const OFFER_SLOT = 99;
/** Where the lens focuses: the jar. Updated every frame by the scene, read by the depth-of-field pass. */
const FOCUS = new THREE.Vector3();
const FOCUS_REF = { current: FOCUS };
const EARTH = new THREE.Color("#281a12");
const CONTENT: Record<string, JarContent> = {
  "homemade-ghee": "ghee",
  "ginger-garlic-paste": "paste",
  "green-chilli-coriander-ginger-garlic-paste": "paste",
};

/** Which jar "slot" is showing for a given t: 0..5 products, 6 = offer (chilli 1kg), -1 = hero chilli. */
function slotAt(t: number, chilliIndex: number) {
  if (t < ACT.products) return { slot: -1, f: 0 };
  if (t >= stage.offerAt) return { slot: OFFER_SLOT, f: t - stage.offerAt };
  const i = Math.floor(t - ACT.products);
  return { slot: i, f: t - ACT.products - i, chilliIndex };
}

function Scene({ products, onReady }: { products: StageProduct[]; onReady: () => void }) {
  const { viewport, camera, scene, size } = useThree();
  const mobile = size.width < 768;
  const q = stage.quality;

  const [tex, setTex] = useState<{
    labels: THREE.Texture[];
    labelMats: THREE.Texture[];
    grains: THREE.Texture[];
    hero: THREE.Texture;
    small: THREE.Texture;
    smallMat: THREE.Texture;
  } | null>(null);
  const chilliIdx = Math.max(0, products.findIndex((p) => p.slug === "signature-chilli-powder"));

  useEffect(() => {
    let alive = true;
    ensureFonts().then(() => {
      if (!alive) return;
      const w = q === 2 ? 2048 : 1536;
      const mw = q === 2 ? 1024 : 768;
      const labels = products.map((p) => makeLabelTexture({ name: p.name, slug: p.slug }, w));
      const labelMats = products.map((p) => makeLabelMaterialMap({ name: p.name, slug: p.slug }, mw));
      const chilli = products[chilliIdx];
      labels.push(makeLabelTexture({ name: chilli.name, slug: chilli.slug, sizeText: "1kg" }, w));
      labelMats.push(makeLabelMaterialMap({ name: chilli.name, slug: chilli.slug, sizeText: "1kg" }, mw));
      const small = makeLabelTexture({ name: chilli.name, slug: chilli.slug, sizeText: "200g FREE" }, 1024);
      const smallMat = makeLabelMaterialMap({ name: chilli.name, slug: chilli.slug, sizeText: "200g FREE" }, 512);
      const grains = products.map((p) => grainTexture(PRODUCT_THEME[p.slug].fill, PRODUCT_THEME[p.slug].fillDeep));
      grains.push(grains[chilliIdx]);
      setTex({ labels, labelMats, grains, hero: labels[chilliIdx], small, smallMat });
    });
    return () => {
      alive = false;
    };
  }, [products, chilliIdx, q]);

  const sets = useIngredientSets(q);
  const burstCount = q === 0 ? 3000 : q === 1 ? 6000 : 10000;
  const baseScaleForBurst = mobile ? 0.6 : 1;

  // --- live refs ---
  const center = useRef(new THREE.Vector3());
  const mouth = useRef(new THREE.Vector3());
  const gatherPt = useRef(new THREE.Vector3());
  const dustColor = useRef(new THREE.Color("#e8a55a"));
  const jar = useRef<THREE.Group>(null);
  const fill = useRef<THREE.Group>(null);
  const small = useRef<THREE.Group>(null);
  const rim = useRef<THREE.PointLight>(null);
  const ribbon = useRef<THREE.Mesh>(null);
  const [slot, setSlot] = useState(-1);
  const bg = useMemo(() => new THREE.Color().copy(EARTH), []);
  const tmpA = useMemo(() => new THREE.Color(), []);
  const tmpB = useMemo(() => new THREE.Color(), []);
  const readied = useRef(false);

  const ribbonGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 4.2;
      pts.push(new THREE.Vector3(Math.cos(a) * 1.15, -1.0 + (i / 120) * 2.3, Math.sin(a) * 1.15 * 0.8));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.06, 12, false);
  }, []);

  const themeOf = (s: number) => {
    if (s < 0) return { bg: "#281a12", glow: "#e0452e" };
    if (s === OFFER_SLOT) return { bg: "#2a120c", glow: "#e5ac26" };
    return PRODUCT_THEME[products[s].slug];
  };

  useFrame(({ clock, pointer }, dt) => {
    const t = stage.t;
    const time = clock.elapsedTime;
    const baseX = mobile ? 0 : Math.min(2.4, viewport.width * 0.23);
    const baseY = mobile ? 1.2 : -0.05;
    const baseS = mobile ? 0.56 : 1;
    stage.spread = mobile ? 0.62 : 1;
    center.current.set(baseX, baseY, 0);

    // jar slot (label swap happens while the jar faces away)
    const { slot: s, f } = slotAt(t, chilliIdx);
    if (s !== slot) setSlot(s);

    // background + dust tint
    const cur = themeOf(s);
    const last = products.length - 1;
    const next = themeOf(s >= 0 && s < last ? s + 1 : s >= 0 && s === last ? OFFER_SLOT : s);
    const k = s >= 0 && s <= last ? smooth(0.75, 1, f) : 0;
    tmpA.set(cur.bg).lerp(tmpB.set(next.bg), k);
    bg.lerp(tmpA, Math.min(1, dt * 4));
    scene.background = bg;
    dustColor.current.lerp(tmpA.set(cur.glow), Math.min(1, dt * 3));
    if (rim.current) rim.current.color.copy(dustColor.current);

    if (jar.current) {
      // transform act: jar steps back, then fills with the powder
      let vis = 1;
      let fillLevel = 0.86;
      if (t >= ACT.transform && t < ACT.products) {
        vis = 1 - smooth(1.02, 1.2, t) + smooth(1.74, 1.9, t);
        fillLevel = t < 1.74 ? 0.1 : lerp(0.1, 0.86, smooth(1.78, 1.99, t));
      }
      // spin through each product change so the label swaps out of sight
      let spin = 0;
      let dip = 0;
      if (t >= ACT.products) {
        spin = smooth(0.84, 1, f) * Math.PI - (1 - smooth(0, 0.16, f)) * Math.PI;
        if (t < ACT.products + 0.16) spin = 0;
        dip = Math.max(smooth(0.84, 1, f), 1 - smooth(0, 0.16, f)) * (t < ACT.products + 0.16 ? 0 : 1);
      }
      const offerShift = smooth(stage.offerAt, stage.offerAt + 0.35, t) * (mobile ? -0.55 : -0.7);
      const sc = baseS * Math.max(0.0001, vis) * (1 - dip * 0.12);
      jar.current.scale.setScalar(sc);
      jar.current.position.set(
        baseX + offerShift + pointer.x * 0.08,
        baseY - 1.0 * sc + Math.sin(time * 0.9) * 0.05,
        0,
      );
      jar.current.rotation.set(0.12 + pointer.y * 0.05, -0.35 + Math.sin(time * 0.35) * 0.22 + spin + pointer.x * 0.15, Math.sin(time * 0.6) * 0.02);
      jar.current.visible = vis > 0.01;
      if (fill.current) fill.current.scale.y = Math.max(0.02, fillLevel * 1.5);
      mouth.current.set(baseX, baseY + 0.8 * baseS, 0);
      gatherPt.current.set(baseX - (mobile ? 0 : 0.2), baseY + 0.15, 0.6);
    }

    if (small.current) {
      const slide = smooth(stage.offerAt + 0.12, stage.offerAt + 0.5, t);
      const out = smooth((stage.offerAt + 1) - 0.05, (stage.offerAt + 1), t);
      small.current.visible = slide > 0.001;
      const sx = baseX + (mobile ? 1.1 : 1.05) * baseS;
      small.current.position.set(lerp(sx + 4, sx, slide), baseY - 1.0 * baseS * 0.55 - 0.45 * baseS + Math.sin(time * 1.1 + 1) * 0.04, 0.35);
      small.current.scale.setScalar(baseS * 0.55 * (1 - out));
      small.current.rotation.set(0.1, -0.5 + (1 - slide) * 2.5 + Math.sin(time * 0.5) * 0.15, 0);
    }

    if (ribbon.current) {
      const v = smooth(ACT.products - 0.05, ACT.products + 0.15, t) * (1 - smooth(ACT.products + 0.82, ACT.products + 1, t));
      ribbon.current.visible = v > 0.01;
      ribbon.current.position.set(baseX, baseY, 0);
      ribbon.current.scale.set(baseS * v, baseS * v, baseS * v);
      ribbon.current.rotation.y = time * 0.35;
    }

    // camera drift
    // cinematic camera: a slow dolly in and back out across each scene, plus a faint handheld drift
    const lp = t - Math.floor(t);
    const dolly = 7.4 - 0.4 * Math.sin(Math.PI * lp);
    const hx = Math.sin(time * 0.71) * 0.022 + Math.sin(time * 1.37) * 0.011;
    const hy = Math.sin(time * 0.53 + 1.3) * 0.018 + Math.sin(time * 1.91) * 0.008;
    camera.position.x += (pointer.x * 0.3 + hx - camera.position.x) * 0.04;
    camera.position.y += (0.15 + pointer.y * 0.18 + hy - camera.position.y) * 0.04;
    camera.position.z += (dolly - camera.position.z) * 0.05;
    camera.lookAt(baseX * 0.25, mobile ? 0.3 : baseY * 0.6, 0);
    FOCUS.copy(center.current);

    if (!readied.current && tex) {
      readied.current = true;
      onReady();
    }
  });

  const jarSlot = slot < 0 ? chilliIdx : slot === OFFER_SLOT ? products.length : slot;
  const label = tex ? (slot < 0 ? tex.hero : tex.labels[jarSlot]) : null;
  const slug = slot === OFFER_SLOT || slot < 0 ? products[chilliIdx].slug : products[jarSlot].slug;
  const theme = PRODUCT_THEME[slug];
  const inRange = (i: number) => (t: number) => {
    const a = ACT.products + i;
    return smooth(a - 0.08, a + 0.14, t) * (1 - smooth(a + 0.84, a + 1.02, t));
  };

  return (
    <>
      <fog attach="fog" args={["#1d130d", 7, 16]} />
      <ambientLight intensity={0.25} />
      <hemisphereLight args={["#ffe2bd", "#2a1a10", 0.6]} />
      <directionalLight position={[-4, 5, 5]} intensity={2.6} color="#ffd6a0" />
      <directionalLight position={[3, 1, 4]} intensity={0.5} color="#fff2e0" />
      <pointLight ref={rim} position={[2.8, 2, -2.5]} intensity={28} distance={12} decay={2} />
      <Environment resolution={q === 2 ? 256 : 128} frames={1}>
        <Lightformer form="rect" intensity={3} position={[-3, 3, 4]} scale={[4, 2, 1]} color="#ffe0b8" />
        <Lightformer form="rect" intensity={1.5} position={[4, 1, 2]} scale={[2, 4, 1]} color="#fff" />
        <Lightformer form="ring" intensity={2} position={[0, 4, -4]} scale={3} color="#e5ac26" />
      </Environment>

      {label && tex && (
        <Jar
          ref={jar}
          fillRef={fill}
          label={label}
          labelMaterial={slot < 0 ? tex.labelMats[chilliIdx] : tex.labelMats[jarSlot]}
          hq={q === 2}
          fillMap={CONTENT[slug] === "ghee" ? null : tex.grains[jarSlot]}
          fillColor={CONTENT[slug] === "ghee" ? theme.fill : "#ffffff"}
          content={CONTENT[slug] ?? "powder"}
        />
      )}
      {tex && (
        <group ref={small}>
          <Jar label={tex.small} labelMaterial={tex.smallMat} fillMap={tex.grains[chilliIdx]} fillColor="#ffffff" content="powder" />
        </group>
      )}

      <mesh ref={ribbon} geometry={ribbonGeo} visible={false}>
        <meshPhysicalMaterial color="#f2bd45" roughness={0.12} clearcoat={1} emissive="#7a4300" emissiveIntensity={0.35} transparent opacity={0.92} />
      </mesh>

      {/* spice explosions behind the jar: hero chilli, one per product, and the offer */}
      <SpiceBurst
        slug="signature-chilli-powder"
        count={burstCount}
        position={center}
        scale={baseScaleForBurst}
        seed={1}
        visibility={(t) => 1 - smooth(1.0, 1.22, t)}
      />
      {products.map((p, i) => (
        <SpiceBurst key={`burst-${p.slug}`} slug={p.slug} count={burstCount} position={center} scale={baseScaleForBurst} seed={i + 2} visibility={inRange(i)} />
      ))}
      <SpiceBurst
        slug="signature-chilli-powder"
        count={burstCount}
        position={center}
        scale={baseScaleForBurst}
        seed={9}
        visibility={(t) => smooth(stage.offerAt + 0.05, stage.offerAt + 0.3, t)}
      />

      {/* hero chillies: drift, then gather and break into powder */}
      <Swarm
        groups={sets.hero}
        seed={21}
        center={center}
        radius={[1.4, 2.7]}
        visibility={(t) => (t < ACT.transform ? 1 : 1 - smooth(1.3, 1.42, t))}
        gather={(t) => smooth(1.02, 1.3, t)}
        gatherPoint={gatherPt}
        clearFront
      />
      <PowderVortex count={q === 0 ? 5000 : q === 1 ? 9000 : 16000} center={gatherPt} mouth={mouth} />

      {products.map((p, i) => (
        <Swarm key={p.slug} groups={sets.byIngredient[PRODUCT_THEME[p.slug].ingredient]} seed={40 + i} center={center} visibility={inRange(i)} clearFront />
      ))}
      <Swarm
        groups={sets.hero}
        seed={77}
        center={center}
        radius={[1.6, 2.6]}
        visibility={(t) => smooth(stage.offerAt + 0.05, stage.offerAt + 0.3, t) * 0.85}
      />

      <Dust count={q === 0 ? 260 : q === 1 ? 600 : 1100} color={dustColor} />
    </>
  );
}

export default function HomeCanvas({ products, active, onReady }: { products: StageProduct[]; active: boolean; onReady: () => void }) {
  const [dpr, setDpr] = useState<[number, number]>([1, 1.75]);
  // camera finish follows device quality and steps down if frames start to drop
  const [fx, setFx] = useState<0 | 1 | 2>(stage.quality);
  return (
    <Canvas
      dpr={dpr}
      frameloop={active ? "always" : "never"}
      camera={{ position: [0, 0.15, 7.4], fov: 33, near: 0.1, far: 40 }}
      gl={{ antialias: stage.quality > 0, powerPreference: "high-performance", alpha: false }}
      onCreated={({ gl }) => {
        gl.toneMapping = fx ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
      aria-hidden="true"
    >
      <PerformanceMonitor
        onDecline={() => {
          setDpr([1, 1]);
          setFx((f) => (f > 0 ? ((f - 1) as 0 | 1) : 0));
        }}
        onIncline={() => setDpr([1, stage.quality === 2 ? 2 : 1.5])}
      />
      <Scene products={products} onReady={onReady} />
      <ToneMappingSync fx={fx} />
      <CinematicFX level={fx} focus={FOCUS_REF} bokeh={2.5} />
    </Canvas>
  );
}

/** Keeps the renderer's own tone mapping off while the cinematic pass (which tone-maps) is active, and on otherwise. */
function ToneMappingSync({ fx }: { fx: 0 | 1 | 2 }) {
  const { gl } = useThree();
  useEffect(() => {
    gl.toneMapping = fx ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  }, [fx, gl]);
  return null;
}
