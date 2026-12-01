"use client";

import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import { PRODUCT_THEME } from "@/lib/site";
import { Jar, type JarContent } from "./Jar";
import { Swarm, type SwarmGroup } from "./Swarm";
import { Dust, PowderVortex } from "./Particles";
import { ensureFonts, grainTexture, makeLabelTexture } from "./labelTexture";
import {
  chilliGeometry,
  corianderGeometry,
  dropletGeometry,
  garlicGeometry,
  leafGeometry,
  rootGeometry,
  seedGeometry,
} from "./geometries";
import { ACT, lerp, smooth, stage } from "./stage";

export type StageProduct = { slug: string; name: string };

const OFFER_SLOT = 99;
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

  const [tex, setTex] = useState<{ labels: THREE.Texture[]; grains: THREE.Texture[]; hero: THREE.Texture; small: THREE.Texture } | null>(null);
  const chilliIdx = Math.max(0, products.findIndex((p) => p.slug === "signature-chilli-powder"));

  useEffect(() => {
    let alive = true;
    ensureFonts().then(() => {
      if (!alive) return;
      const w = q === 2 ? 1536 : 1024;
      const labels = products.map((p) => {
        const th = PRODUCT_THEME[p.slug];
        return makeLabelTexture({ name: p.name, labelColor: th.label, accent: p.slug.includes("green") ? "#294d35" : "#a62020" }, w);
      });
      const chilli = products[chilliIdx];
      labels.push(makeLabelTexture({ name: chilli.name, labelColor: PRODUCT_THEME[chilli.slug].label, accent: "#a62020", sizeText: "1kg" }, w));
      const small = makeLabelTexture({ name: chilli.name, labelColor: PRODUCT_THEME[chilli.slug].label, accent: "#a62020", sizeText: "200g FREE" }, 1024);
      const grains = products.map((p) => grainTexture(PRODUCT_THEME[p.slug].fill, PRODUCT_THEME[p.slug].fillDeep));
      grains.push(grains[chilliIdx]);
      setTex({ labels, grains, hero: labels[chilliIdx], small });
    });
    return () => {
      alive = false;
    };
  }, [products, chilliIdx, q]);

  // --- materials & geometries (built once) ---
  const mats = useMemo(() => {
    const std = (roughness: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0, ...extra });
    const phys = (roughness: number) => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness, clearcoat: 0.6, clearcoatRoughness: 0.4, side: THREE.DoubleSide });
    return { dried: std(0.42), glossy: phys(0.35), leaf: phys(0.45), matte: std(0.85), ghee: new THREE.MeshPhysicalMaterial({ color: "#f0b93c", roughness: 0.15, clearcoat: 1, emissive: "#6b3c00", emissiveIntensity: 0.25, vertexColors: true }) };
  }, []);

  const sets = useMemo(() => {
    const dried = [0, 1, 2].map((s) => chilliGeometry({ body: "#9e1b12", stem: "#6b5a2a", seed: 3 + s, bend: 0.12 + s * 0.06, wrinkle: 0.14 }));
    const green = chilliGeometry({ body: "#3f7d22", stem: "#5d7d2a", seed: 11, girth: 0.075, length: 1.1, wrinkle: 0.03, bend: 0.22 });
    const curry = leafGeometry({ color: "#2f5a22", length: 0.42, width: 0.12, seed: 4 });
    const cori = corianderGeometry("#4f8a2e");
    const garlic = garlicGeometry();
    const ginger = rootGeometry("#c9a66b", 5);
    const turmeric = rootGeometry("#c8771d", 6, true);
    const cumin = seedGeometry("#6b4a26", "cumin");
    const pepper = seedGeometry("#2b211b", "pepper");
    const cinnamon = seedGeometry("#7a4122", "cinnamon");
    const drop = dropletGeometry();
    const g = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number, scale: [number, number]): SwarmGroup => ({ geometry, material, count, scale });
    const n = (x: number) => Math.max(2, Math.round(x * (q === 0 ? 0.55 : 1)));
    return {
      hero: dried.map((d) => g(d, mats.dried, n(5), [0.7, 1.05])),
      byIngredient: {
        ghee: [g(drop, mats.ghee, n(16), [0.6, 1.3])],
        masala: [g(curry, mats.leaf, n(10), [0.8, 1.2]), g(cumin, mats.matte, n(26), [0.9, 1.4]), g(pepper, mats.matte, n(18), [0.9, 1.3]), g(cinnamon, mats.matte, n(4), [0.8, 1])],
        turmeric: [g(turmeric, mats.matte, n(9), [0.9, 1.3])],
        chilli: [g(dried[0], mats.dried, n(7), [0.7, 1]), g(dried[2], mats.dried, n(6), [0.7, 1])],
        gingergarlic: [g(garlic, mats.glossy, n(12), [0.9, 1.3]), g(ginger, mats.matte, n(7), [0.9, 1.2])],
        green: [g(green, mats.glossy, n(7), [0.7, 1]), g(cori, mats.leaf, n(10), [0.9, 1.3]), g(garlic, mats.glossy, n(4), [0.8, 1]), g(ginger, mats.matte, n(3), [0.8, 1])],
      } as Record<string, SwarmGroup[]>,
    };
  }, [mats, q]);

  // --- live refs ---
  const center = useRef(new THREE.Vector3());
  const mouth = useRef(new THREE.Vector3());
  const gatherPt = useRef(new THREE.Vector3());
  const dustColor = useRef(new THREE.Color("#e8a55a"));
  const jar = useRef<THREE.Group>(null);
  const fill = useRef<THREE.Mesh>(null);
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
        baseY - 0.95 * sc + Math.sin(time * 0.9) * 0.05,
        0,
      );
      jar.current.rotation.set(0.12 + pointer.y * 0.05, -0.35 + Math.sin(time * 0.35) * 0.22 + spin + pointer.x * 0.15, Math.sin(time * 0.6) * 0.02);
      jar.current.visible = vis > 0.01;
      if (fill.current) fill.current.scale.y = Math.max(0.02, fillLevel * 1.38);
      mouth.current.set(baseX, baseY + 0.75 * baseS, 0);
      gatherPt.current.set(baseX - (mobile ? 0 : 0.2), baseY + 0.15, 0.6);
    }

    if (small.current) {
      const slide = smooth(stage.offerAt + 0.12, stage.offerAt + 0.5, t);
      const out = smooth((stage.offerAt + 1) - 0.05, (stage.offerAt + 1), t);
      small.current.visible = slide > 0.001;
      const sx = baseX + (mobile ? 1.1 : 1.05) * baseS;
      small.current.position.set(lerp(sx + 4, sx, slide), baseY - 0.95 * baseS * 0.55 - 0.42 * baseS + Math.sin(time * 1.1 + 1) * 0.04, 0.35);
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
    camera.position.x += (pointer.x * 0.3 - camera.position.x) * 0.04;
    camera.position.y += (0.15 + pointer.y * 0.18 - camera.position.y) * 0.04;
    camera.lookAt(baseX * 0.25, mobile ? 0.3 : baseY * 0.6, 0);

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
          fillMap={CONTENT[slug] === "ghee" ? null : tex.grains[jarSlot]}
          fillColor={CONTENT[slug] === "ghee" ? theme.fill : "#ffffff"}
          content={CONTENT[slug] ?? "powder"}
        />
      )}
      {tex && (
        <group ref={small}>
          <Jar label={tex.small} fillMap={tex.grains[chilliIdx]} fillColor="#ffffff" content="powder" />
        </group>
      )}

      <mesh ref={ribbon} geometry={ribbonGeo} visible={false}>
        <meshPhysicalMaterial color="#f2bd45" roughness={0.12} clearcoat={1} emissive="#7a4300" emissiveIntensity={0.35} transparent opacity={0.92} />
      </mesh>

      {/* hero chillies: drift, then gather and break into powder */}
      <Swarm
        groups={sets.hero}
        seed={21}
        center={center}
        radius={[1.4, 2.7]}
        visibility={(t) => (t < ACT.transform ? 1 : 1 - smooth(1.3, 1.42, t))}
        gather={(t) => smooth(1.02, 1.3, t)}
        gatherPoint={gatherPt}
      />
      <PowderVortex count={q === 0 ? 5000 : q === 1 ? 9000 : 16000} center={gatherPt} mouth={mouth} />

      {products.map((p, i) => (
        <Swarm key={p.slug} groups={sets.byIngredient[PRODUCT_THEME[p.slug].ingredient]} seed={40 + i} center={center} visibility={inRange(i)} />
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
  return (
    <Canvas
      dpr={dpr}
      frameloop={active ? "always" : "never"}
      camera={{ position: [0, 0.15, 7.4], fov: 33, near: 0.1, far: 40 }}
      gl={{ antialias: stage.quality > 0, powerPreference: "high-performance", alpha: false }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
      aria-hidden="true"
    >
      <PerformanceMonitor onDecline={() => setDpr([1, 1])} onIncline={() => setDpr([1, stage.quality === 2 ? 2 : 1.5])} />
      <Scene products={products} onReady={onReady} />
    </Canvas>
  );
}
