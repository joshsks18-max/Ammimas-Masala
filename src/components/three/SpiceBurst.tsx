"use client";

import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { rng } from "./geometries";
import { softSprite } from "./labelTexture";
import { stage } from "./stage";

/** Powder colours (light → deep) and glow for each product's explosion. */
export const BURST_PALETTE: Record<string, { powder: [string, string, string]; glow: string; embers: string }> = {
  "signature-chilli-powder": { powder: ["#ff5a2a", "#d2261a", "#7a0f08"], glow: "#ff4a1a", embers: "#ffb347" },
  "organic-turmeric-powder": { powder: ["#ffd23a", "#f0a815", "#b5650d"], glow: "#ffb21f", embers: "#ffe08a" },
  "all-in-one-curry-masala": { powder: ["#e8823a", "#a8441a", "#5e2409"], glow: "#ff7a2a", embers: "#ffb060" },
  "homemade-ghee": { powder: ["#fff0b0", "#f2c14e", "#c48a1c"], glow: "#ffc84a", embers: "#fff1c0" },
  "ginger-garlic-paste": { powder: ["#fbf1d6", "#e2c98f", "#a88752"], glow: "#ffd98a", embers: "#fff6dc" },
  "green-chilli-coriander-ginger-garlic-paste": { powder: ["#b6e05a", "#5ea23a", "#2a5a16"], glow: "#8fd14a", embers: "#e9ffb0" },
};

const vert = /* glsl */ `
  attribute vec3 color;
  attribute float aSeed;
  attribute float aSize;
  uniform float uTime;
  uniform float uPixel;
  uniform float uScale;
  uniform float uFocus;
  varying vec3 vColor;
  varying float vSeed;
  varying float vBlur;
  void main() {
    vec3 p = position;
    float breathe = 1.0 + sin(uTime * 0.6 + aSeed * 20.0) * 0.025;
    p.xy *= breathe;
    p.y += sin(uTime * 0.35 + aSeed * 40.0) * 0.03;
    p.x += cos(uTime * 0.3 + aSeed * 30.0) * 0.03;
    vColor = color;
    vSeed = aSeed;
    vec4 mv = modelViewMatrix * vec4(p * uScale, 1.0);
    // lens: distance from the focal plane opens the particle into a soft bokeh disc
    vBlur = clamp((abs(-mv.z - uFocus) - 0.6) / 3.2, 0.0, 1.0);
    gl_PointSize = aSize * uPixel * uScale / -mv.z * (1.0 + vBlur * 1.3);
    gl_Position = projectionMatrix * mv;
  }
`;
const frag = /* glsl */ `
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vSeed;
  varying float vBlur;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    // in focus: a crisp grain with a soft edge; out of focus: a faint, flat disc with a brighter rim
    float core = smoothstep(0.5, mix(0.2, 0.44, vBlur), d);
    float rim = smoothstep(0.32, 0.47, d) * (1.0 - smoothstep(0.47, 0.5, d)) * vBlur * 0.6;
    float a = (core + rim) / (1.0 + vBlur * 2.0);
    gl_FragColor = vec4(vColor * (0.8 + vSeed * 0.3), a * uOpacity);
  }
`;
const emberVert = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uPixel;
  uniform float uScale;
  varying float vLife;
  void main() {
    float life = fract(uTime * (0.05 + aSeed * 0.08) + aSeed);
    vec3 p = position;
    p.y += life * 3.2;
    p.x += sin(life * 6.0 + aSeed * 30.0) * 0.25;
    vLife = life;
    vec4 mv = modelViewMatrix * vec4(p * uScale, 1.0);
    gl_PointSize = (1.0 + aSeed * 2.5) * uPixel * uScale / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const emberFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vLife;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.0, d) * sin(vLife * 3.14159);
    gl_FragColor = vec4(uColor, a * uOpacity);
  }
`;

/**
 * An explosion of spice powder behind the jar with a powder pile on the floor, rising embers, a warm glow and smoke.
 * Local origin = jar centre; floor at y = floorY.
 */
export function SpiceBurst({
  slug,
  count = 9000,
  floorY = -1.03,
  visibility,
  position,
  scale = 1,
  seed = 1,
}: {
  slug: string;
  count?: number;
  floorY?: number;
  /** Driven from the homepage scroll timeline; omit for always visible. */
  visibility?: (t: number) => number;
  position?: React.RefObject<THREE.Vector3> | [number, number, number];
  scale?: number;
  seed?: number;
}) {
  const pal = BURST_PALETTE[slug] ?? BURST_PALETTE["signature-chilli-powder"];
  const { gl, camera } = useThree();
  const focusTmp = useMemo(() => new THREE.Vector3(), []);
  const root = useRef<THREE.Group>(null);
  const smoke = useRef<THREE.Group>(null);

  const geo = useMemo(() => {
    const r = rng(seed * 101 + 7);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sd = new Float32Array(count);
    const sz = new Float32Array(count);
    const cols = pal.powder.map((c) => new THREE.Color(c));
    const tmp = new THREE.Color();
    const gauss = () => (r() + r() + r() - 1.5) / 1.5;
    for (let i = 0; i < count; i++) {
      const k = r();
      let x: number, y: number, z: number, size: number;
      if (k < 0.6) {
        // main cloud: a fan opening upwards behind the jar, densest at the core
        const a = gauss() * 1.05;
        const rad = Math.pow(r(), 0.6) * 2.7;
        x = Math.sin(a) * rad * 1.15;
        y = Math.cos(a) * rad * 0.95 + 0.25 + gauss() * 0.25;
        z = -0.55 - r() * 1.3 + gauss() * 0.3;
        size = 0.9 + Math.pow(r(), 4) * 4.5 * (1 - rad / 3);
      } else if (k < 0.74) {
        // fine spray thrown wider
        const a = (r() - 0.5) * Math.PI * 1.5;
        const rad = 1.5 + r() * 2.6;
        x = Math.sin(a) * rad * 1.2;
        y = Math.cos(a) * rad * 0.9 + 0.1;
        z = -1.4 + r() * 2.2;
        size = 0.6 + r() * 1.2;
      } else {
        // powder heaped on the floor, in front of and around the jar
        const ang = r() * Math.PI * 2;
        const rad = Math.pow(r(), 0.7) * 2.6;
        x = Math.cos(ang) * rad * 1.15;
        z = Math.sin(ang) * rad * 0.55 + 0.15;
        // a low mound: taller near the jar, thinning out
        y = floorY + Math.max(0, 0.22 - rad * 0.09) * Math.pow(r(), 0.5) + 0.005;
        size = 0.7 + r() * 1.3;
      }
      pos.set([x, y, z], i * 3);
      const ci = r();
      tmp.copy(cols[0]).lerp(cols[1], Math.min(1, ci * 1.6)).lerp(cols[2], Math.max(0, ci - 0.55) * 2);
      col.set([tmp.r, tmp.g, tmp.b], i * 3);
      sd[i] = r();
      sz[i] = size;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(sd, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(sz, 1));
    return g;
  }, [count, floorY, pal, seed]);

  const emberGeo = useMemo(() => {
    const r = rng(seed * 31 + 3);
    const n = Math.round(count / 30);
    const pos = new Float32Array(n * 3);
    const sd = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([(r() - 0.5) * 4, floorY + r() * 0.5, -1.2 + r() * 2], i * 3);
      sd[i] = r();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(sd, 1));
    return g;
  }, [count, floorY, seed]);

  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: { value: 0 }, uPixel: { value: 24 }, uScale: { value: scale }, uOpacity: { value: 1 }, uFocus: { value: 7 } },
      }),
    [scale],
  );
  const emberMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: emberVert,
        fragmentShader: emberFrag,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uPixel: { value: 24 }, uScale: { value: scale }, uColor: { value: new THREE.Color(pal.embers) }, uOpacity: { value: 1 } },
      }),
    [pal, scale],
  );
  const glowTex = useMemo(() => softSprite("glow"), []);
  const smokeTex = useMemo(() => softSprite("smoke", 512), []);
  const glowMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: glowTex, color: pal.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }),
    [glowTex, pal],
  );
  const smokeMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: smokeTex, color: pal.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35 }),
    [smokeTex, pal],
  );
  useEffect(
    () => () => {
      [geo, emberGeo].forEach((g) => g.dispose());
      [mat, emberMat, glowMat, smokeMat].forEach((m) => m.dispose());
      [glowTex, smokeTex].forEach((t) => t.dispose());
    },
    [geo, emberGeo, mat, emberMat, glowMat, smokeMat, glowTex, smokeTex],
  );

  useFrame(({ clock }) => {
    const v = visibility ? visibility(stage.t) : 1;
    if (root.current) {
      root.current.visible = v > 0.01;
      if (position && !Array.isArray(position)) root.current.position.copy(position.current!);
      // burst outwards as it appears
      root.current.scale.setScalar(0.55 + 0.45 * (1 - Math.pow(1 - v, 3)));
    }
    if (v <= 0.01) return;
    const t = clock.elapsedTime;
    const px = gl.getPixelRatio() * 26 * (gl.domElement.clientHeight / 900);
    mat.uniforms.uTime.value = t;
    mat.uniforms.uPixel.value = px;
    mat.uniforms.uOpacity.value = v;
    // focus on the jar (this burst's origin)
    root.current?.getWorldPosition(focusTmp);
    mat.uniforms.uFocus.value = camera.position.distanceTo(focusTmp);
    emberMat.uniforms.uTime.value = t;
    emberMat.uniforms.uPixel.value = px;
    emberMat.uniforms.uOpacity.value = v;
    glowMat.opacity = 0.26 * v;
    smokeMat.opacity = 0.15 * v;
    smoke.current?.children.forEach((c, i) => {
      c.rotation.z = t * 0.03 * (i % 2 ? 1 : -1) + i;
    });
  });

  return (
    <group ref={root} position={Array.isArray(position) ? position : undefined}>
      <mesh material={glowMat} position={[0, 0.3, -1.9]} scale={[6.5 * scale, 6.5 * scale, 1]} renderOrder={-2}>
        <planeGeometry />
      </mesh>
      <group ref={smoke}>
        {[
          [-1.3, 1.2, -1.6, 4.2],
          [1.4, 1.6, -1.7, 4.8],
          [0, 2.4, -2.0, 5.5],
          [-0.4, 0.4, -1.4, 3.6],
        ].map(([x, y, z, s], i) => (
          <mesh key={i} material={smokeMat} position={[x * scale, y * scale, z]} scale={[s * scale, s * scale, 1]} renderOrder={-1}>
            <planeGeometry />
          </mesh>
        ))}
      </group>
      <points geometry={geo} material={mat} frustumCulled={false} />
      <points geometry={emberGeo} material={emberMat} frustumCulled={false} />
    </group>
  );
}
