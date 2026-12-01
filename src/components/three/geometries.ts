import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Deterministic pseudo-random so every visitor sees the same arrangement. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function paint(geo: THREE.BufferGeometry, color: THREE.Color | ((y: number, i: number) => THREE.Color)) {
  const n = geo.attributes.position.count;
  const colors = new Float32Array(n * 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < n; i++) {
    const c = typeof color === "function" ? color(pos.getY(i), i) : color;
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

function strip(geo: THREE.BufferGeometry) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (!["position", "normal", "color"].includes(k)) g.deleteAttribute(k);
  return g;
}

/**
 * A chilli pod: a tapered, gently bent tube with a wrinkled skin, a calyx and a stem.
 * Built along +Y, ~1 unit long.
 */
export function chilliGeometry({
  body,
  stem,
  length = 1,
  girth = 0.11,
  wrinkle = 0.12,
  bend = 0.18,
  seed = 1,
}: { body: string; stem: string; length?: number; girth?: number; wrinkle?: number; bend?: number; seed?: number }) {
  const r = rng(seed);
  const pts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(bend * 0.3, length * 0.33, (r() - 0.5) * 0.05),
    new THREE.Vector3(bend * 0.9, length * 0.7, (r() - 0.5) * 0.06),
    new THREE.Vector3(bend * 1.9, length, 0),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const tubular = 48;
  const radial = 14;
  const tube = new THREE.TubeGeometry(curve, tubular, girth, radial, false);
  const pos = tube.attributes.position;
  const frames = curve.computeFrenetFrames(tubular, false);
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    curve.getPointAt(t, center);
    // Rounded shoulder at the stem end, long taper to a point at the tip.
    const profile = Math.pow(Math.sin(Math.min(1, t * 3.2 + 0.25) * Math.PI * 0.5), 0.7) * Math.pow(1 - t, 0.55);
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, idx).sub(center);
      const theta = (j / radial) * Math.PI * 2;
      const wr = 1 + wrinkle * (Math.sin(theta * 5 + t * 23) * 0.6 + Math.sin(theta * 3 - t * 41) * 0.4);
      v.multiplyScalar(profile * wr).add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
    void frames;
  }
  tube.computeVertexNormals();
  const bodyCol = new THREE.Color(body);
  const darker = bodyCol.clone().multiplyScalar(0.62);
  paint(tube, (y) => bodyCol.clone().lerp(darker, Math.min(1, Math.max(0, (y / length) * 0.9))));

  const calyx = new THREE.SphereGeometry(girth * 1.05, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
  calyx.rotateX(Math.PI);
  calyx.translate(0, girth * 0.35, 0);
  paint(calyx, new THREE.Color(stem));

  const stemGeo = new THREE.CylinderGeometry(girth * 0.18, girth * 0.28, length * 0.22, 8);
  stemGeo.translate(0, -length * 0.1, 0);
  stemGeo.rotateZ(0.35);
  paint(stemGeo, new THREE.Color(stem).multiplyScalar(0.85));

  const g = mergeGeometries([strip(tube), strip(calyx), strip(stemGeo)])!;
  g.translate(-bend, -length * 0.45, 0);
  return g;
}

/** A leaf as a cambered strip: pointed tip, folded along the midrib. Built along +Y. */
export function leafGeometry({ color, length = 0.55, width = 0.22, lobes = 0, seed = 2 }: { color: string; length?: number; width?: number; lobes?: number; seed?: number }) {
  const r = rng(seed);
  const segL = 20;
  const segW = 6;
  const verts: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segL; i++) {
    const t = i / segL;
    let w = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.85) * width * (1 - t * 0.25);
    if (lobes) w *= 0.78 + 0.22 * Math.abs(Math.sin(t * Math.PI * lobes));
    for (let j = 0; j <= segW; j++) {
      const s = j / segW - 0.5;
      const x = s * 2 * w;
      const y = t * length;
      const z = Math.abs(s) * w * 0.55 + Math.pow(t, 2) * length * 0.18 + (r() - 0.5) * 0.004;
      verts.push(x, y, z);
    }
  }
  for (let i = 0; i < segL; i++)
    for (let j = 0; j < segW; j++) {
      const a = i * (segW + 1) + j;
      const b = a + segW + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const base = new THREE.Color(color);
  const mid = base.clone().offsetHSL(0.02, 0.05, 0.08);
  const geo = paint(g, (y, i) => ((i % (segW + 1)) === segW / 2 ? mid : base.clone().offsetHSL(0, 0, (y / length) * -0.05)));
  geo.translate(0, -length / 2, 0);
  return strip(geo);
}

export function corianderGeometry(color: string) {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const leaf = leafGeometry({ color, length: 0.26, width: 0.16, lobes: 3, seed: 10 + k });
    leaf.rotateZ((k - 1) * 0.9);
    leaf.translate((k - 1) * 0.12, 0.08 + (k === 1 ? 0.05 : 0), 0);
    parts.push(leaf);
  }
  const stem = new THREE.CylinderGeometry(0.008, 0.012, 0.4, 5);
  stem.translate(0, -0.18, 0);
  parts.push(strip(paint(stem, new THREE.Color(color).offsetHSL(0, -0.1, 0.1))));
  return mergeGeometries(parts)!;
}

export function garlicGeometry() {
  const g = new THREE.SphereGeometry(0.13, 20, 16);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const t = (v.y + 0.13) / 0.26;
    const taper = 1 - Math.pow(Math.max(0, t - 0.45) / 0.55, 1.4) * 0.92;
    v.x *= taper * (v.x > 0 ? 0.62 : 1); // one flat face like a real clove
    v.z *= taper;
    v.y *= 1.55;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const cream = new THREE.Color("#efe3cc");
  const blush = new THREE.Color("#d7a9a0");
  return strip(paint(g, (y) => cream.clone().lerp(blush, Math.max(0, -y / 0.2) * 0.45)));
}

/** Knobbly rhizome from merged capsules: ginger (tan) or turmeric (orange-brown). */
export function rootGeometry(color: string, seed: number, slender = false) {
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const n = slender ? 3 : 4;
  let x = 0;
  for (let i = 0; i < n; i++) {
    const len = slender ? 0.32 + r() * 0.18 : 0.18 + r() * 0.14;
    const rad = slender ? 0.055 : 0.075 + r() * 0.03;
    const c = new THREE.CapsuleGeometry(rad, len, 6, 12);
    c.rotateZ(slender ? (r() - 0.5) * 0.9 + (i % 2 ? 1 : -1) * 0.5 : Math.PI / 2 + (r() - 0.5) * 1.2);
    c.translate(x, (r() - 0.5) * 0.12, (r() - 0.5) * 0.06);
    x += slender ? 0.14 : 0.16;
    parts.push(strip(c));
  }
  const g = mergeGeometries(parts)!;
  g.center();
  const base = new THREE.Color(color);
  return paint(g, (_y, i) => base.clone().offsetHSL(0, 0, ((i * 7919) % 13) / 260 - 0.025));
}

export function seedGeometry(color: string, kind: "cumin" | "pepper" | "cinnamon") {
  let g: THREE.BufferGeometry;
  if (kind === "cumin") g = new THREE.CapsuleGeometry(0.022, 0.08, 4, 8);
  else if (kind === "pepper") g = new THREE.IcosahedronGeometry(0.045, 2);
  else {
    g = new THREE.CylinderGeometry(0.05, 0.05, 0.55, 14, 1, true, 0, Math.PI * 1.7);
  }
  return strip(paint(g, new THREE.Color(color)));
}

export function dropletGeometry() {
  const g = new THREE.SphereGeometry(0.08, 18, 14);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const s = y > 0 ? 1 - (y / 0.08) * 0.55 : 1;
    pos.setXYZ(i, pos.getX(i) * s, y * (y > 0 ? 1.7 : 1), pos.getZ(i) * s);
  }
  g.computeVertexNormals();
  return strip(paint(g, new THREE.Color("#f2c14e")));
}

/** Jar profile for a lathe: squat glass jar with shoulder and screw neck. */
export function jarProfile() {
  const p: [number, number][] = [
    [0, 0],
    [0.62, 0],
    [0.72, 0.03],
    [0.76, 0.1],
    [0.765, 0.8],
    [0.76, 1.42],
    [0.73, 1.52],
    [0.64, 1.6],
    [0.6, 1.63],
    [0.6, 1.74],
  ];
  return p.map(([x, y]) => new THREE.Vector2(x, y));
}
