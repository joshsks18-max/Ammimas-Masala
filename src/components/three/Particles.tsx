"use client";

import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { rng } from "./geometries";
import { clamp01, stage } from "./stage";

const vert = /* glsl */ `
  attribute vec3 aStart;
  attribute float aSeed;
  attribute float aSize;
  uniform float uP;
  uniform float uTime;
  uniform vec3 uCenter;
  uniform vec3 uMouth;
  uniform float uPixel;
  uniform float uSpread;
  varying float vAlpha;
  varying float vSeed;
  void main() {
    float burst = smoothstep(0.30, 0.48, uP);
    float swirl = smoothstep(0.46, 0.78, uP);
    float sink  = smoothstep(0.74, 0.96, uP);
    float ang = aSeed * 6.2831 + uTime * (0.35 + aSeed * 0.5) + uP * 9.0 * (0.6 + aSeed);
    float rad = mix(1.1 + aSeed * 1.6, 0.35 + aSeed * 0.35, swirl);
    rad = mix(rad, 0.05 + 0.5 * aSeed * (1.0 - sink), sink);
    float column = (fract(aSeed * 13.7) - 0.5);
    float h = mix(aStart.y * 2.2 + column * 1.8, 0.4 + column * 1.6, swirl);
    vec3 ring = vec3(cos(ang) * rad, 0.0, sin(ang) * rad * 0.6) * uSpread;
    vec3 swirlPos = uCenter + ring + vec3(0.0, h * uSpread, 0.0);
    vec3 sunkPos = uMouth + ring + vec3(0.0, -0.25 * sink + column * 0.2 * (1.0 - sink), 0.0);
    vec3 base = mix(uCenter + aStart * uSpread, mix(swirlPos, sunkPos, sink), burst);
    vAlpha = smoothstep(0.30, 0.38, uP) * (1.0 - smoothstep(0.92, 0.99, uP));
    vSeed = aSeed;
    vec4 mv = modelViewMatrix * vec4(base, 1.0);
    gl_PointSize = aSize * uPixel / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const frag = /* glsl */ `
  uniform vec3 uA;
  uniform vec3 uB;
  varying float vAlpha;
  varying float vSeed;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    float soft = smoothstep(0.5, 0.3, d);
    gl_FragColor = vec4(mix(uA, uB, vSeed), soft * vAlpha);
  }
`;

/** Chilli powder: starts packed where the chillies gathered, bursts, swirls as a vortex, then sinks into the jar mouth. */
export function PowderVortex({ count, center, mouth }: { count: number; center: React.RefObject<THREE.Vector3>; mouth: React.RefObject<THREE.Vector3> }) {
  const pts = useRef<THREE.Points>(null);
  const { gl } = useThree();
  const geo = useMemo(() => {
    const r = rng(7);
    const start = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    const size = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      start.set([(r() - 0.5) * 1.0, (r() - 0.5) * 0.5, (r() - 0.5) * 0.6], i * 3);
      seed[i] = r();
      size[i] = 0.7 + Math.pow(r(), 4) * 2.6;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("aStart", new THREE.BufferAttribute(start, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    return g;
  }, [count]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uP: { value: 0 },
          uTime: { value: 0 },
          uCenter: { value: new THREE.Vector3() },
          uMouth: { value: new THREE.Vector3() },
          uPixel: { value: 40 },
          uSpread: { value: 1 },
          uA: { value: new THREE.Color("#b3261a") },
          uB: { value: new THREE.Color("#e2533a") },
        },
      }),
    [],
  );
  useFrame(({ clock }) => {
    const p = clamp01(stage.t - 1);
    const on = p > 0.28 && p < 0.995;
    if (pts.current) pts.current.visible = on;
    if (!on) return;
    mat.uniforms.uP.value = p;
    mat.uniforms.uSpread.value = stage.spread;
    mat.uniforms.uTime.value = clock.elapsedTime;
    mat.uniforms.uCenter.value.copy(center.current!);
    mat.uniforms.uMouth.value.copy(mouth.current!);
    mat.uniforms.uPixel.value = gl.getPixelRatio() * 26 * (gl.domElement.clientHeight / 900);
  });
  return <points ref={pts} geometry={geo} material={mat} frustumCulled={false} />;
}

const dustVert = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uPixel;
  varying float vSeed;
  void main() {
    vec3 p = position;
    p.y += mod(uTime * (0.03 + aSeed * 0.05) + aSeed * 7.0, 6.0) - 3.0;
    p.x += sin(uTime * 0.2 + aSeed * 30.0) * 0.25;
    vSeed = aSeed;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = (1.0 + aSeed * 2.6) * uPixel / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const dustFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vSeed;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(uColor, smoothstep(0.5, 0.0, d) * uOpacity * (0.35 + vSeed * 0.65));
  }
`;

/** Atmospheric dust lit by the key light; tinted per product. */
export function Dust({ count, color }: { count: number; color: React.RefObject<THREE.Color> }) {
  const { gl } = useThree();
  const geo = useMemo(() => {
    const r = rng(3);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos.set([(r() - 0.5) * 12, (r() - 0.5) * 6, -r() * 6 + 1.5], i * 3);
      seed[i] = r();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    return g;
  }, [count]);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: dustVert,
        fragmentShader: dustFrag,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uPixel: { value: 30 }, uColor: { value: new THREE.Color() }, uOpacity: { value: 0.55 } },
      }),
    [],
  );
  useFrame(({ clock }) => {
    mat.uniforms.uTime.value = clock.elapsedTime;
    mat.uniforms.uPixel.value = gl.getPixelRatio() * 30;
    mat.uniforms.uColor.value.copy(color.current!);
  });
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}
