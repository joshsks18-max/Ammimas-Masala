"use client";

import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { rng } from "./geometries";
import { stage } from "./stage";

export type SwarmGroup = {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  count: number;
  scale: [number, number];
};

type Inst = { a: number; r: number; y: number; z: number; speed: number; phase: number; rot: THREE.Euler; spin: THREE.Vector3; s: number; gx: number; gy: number; gz: number };

/**
 * Ingredients orbiting the jar. `visibility(t)` scales them in/out; `gather(t)` pulls them into a tight bundle
 * (used by the hero chillies just before they break into powder).
 */
export function Swarm({
  groups,
  seed,
  center,
  radius = [1.35, 2.5],
  height = [-1.1, 1.5],
  visibility,
  gather,
  gatherPoint,
  clearFront = false,
}: {
  groups: SwarmGroup[];
  seed: number;
  center: React.RefObject<THREE.Vector3>;
  radius?: [number, number];
  height?: [number, number];
  visibility: (t: number) => number;
  gather?: (t: number) => number;
  gatherPoint?: React.RefObject<THREE.Vector3>;
  /** Keep pieces out of the space between the camera and the jar, so the label stays readable. */
  clearFront?: boolean;
}) {
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const root = useRef<THREE.Group>(null);
  const data = useMemo(() => {
    const r = rng(seed);
    return groups.map((g, gi) =>
      Array.from({ length: g.count }, (_, i): Inst => {
        const a = ((i + gi * 0.37) / g.count) * Math.PI * 2 + r() * 0.8;
        return {
          a,
          r: radius[0] + r() * (radius[1] - radius[0]),
          y: height[0] + r() * (height[1] - height[0]),
          z: (r() - 0.5) * 0.8,
          speed: (0.04 + r() * 0.07) * (r() > 0.5 ? 1 : -1),
          phase: r() * Math.PI * 2,
          rot: new THREE.Euler(r() * Math.PI * 2, r() * Math.PI * 2, r() * Math.PI * 2),
          spin: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.5),
          s: g.scale[0] + r() * (g.scale[1] - g.scale[0]),
          gx: (r() - 0.5) * 0.9,
          gy: (r() - 0.5) * 0.5,
          gz: (r() - 0.5) * 0.6,
        };
      }),
    );
  }, [groups, seed, radius, height]);

  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  const p = useMemo(() => new THREE.Vector3(), []);
  const sc = useMemo(() => new THREE.Vector3(), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    const t = stage.t;
    const v = visibility(t);
    if (root.current) root.current.visible = v > 0.002;
    if (v <= 0.002) return;
    const time = clock.elapsedTime;
    const g = gather?.(t) ?? 0;
    const c = center.current!;
    const gp = gatherPoint?.current ?? c;
    const ease = 1 - Math.pow(1 - v, 3);
    data.forEach((list, gi) => {
      const mesh = refs.current[gi];
      if (!mesh) return;
      list.forEach((d, i) => {
        const ang = d.a + time * d.speed * (1 - g);
        const k = stage.spread;
        const spread = (1 + (1 - ease) * 0.9) * k;
        const ox = Math.cos(ang) * d.r * spread;
        const oz = Math.sin(ang) * d.r * 0.55 * spread + d.z;
        const oy = d.y * k + Math.sin(time * 0.55 + d.phase) * 0.09;
        // keep the left side (where the copy sits) clear: items drifting left sink back and shrink
        const leftward = k < 1 ? 0 : Math.max(0, -ox - 0.9);
        const front = clearFront && Math.abs(ox) < 1.35 ? Math.min(oz, -0.9 - Math.abs(oz) * 0.3) : oz;
        p.set(c.x + ox, c.y + oy, c.z + front - leftward * 2.4);
        if (g > 0) p.lerp(tmp.set(gp.x + d.gx, gp.y + d.gy, gp.z + d.gz), g);
        e.set(d.rot.x + time * d.spin.x, d.rot.y + time * d.spin.y, d.rot.z + time * d.spin.z);
        q.setFromEuler(e);
        sc.setScalar(d.s * ease * (0.4 + 0.6 * k) * (1 / (1 + leftward * 0.5)));
        m.compose(p, q, sc);
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  });

  return (
    <group ref={root}>
      {groups.map((g, gi) => (
        <instancedMesh
          key={gi}
          ref={(el) => {
            refs.current[gi] = el;
          }}
          args={[g.geometry, g.material, g.count]}
          frustumCulled={false}
          castShadow={false}
        />
      ))}
    </group>
  );
}
