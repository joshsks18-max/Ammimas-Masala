"use client";

import * as THREE from "three";
import { forwardRef, useMemo } from "react";
import { MeshTransmissionMaterial } from "@react-three/drei";
import { knurlNormalMap } from "./labelTexture";

export type JarContent = "powder" | "ghee" | "paste";

/** Circumradius of the hexagonal body; each flat face is this wide. */
const R = 0.8;
const BODY_H = 1.5;
const LID_Y = 1.7;
export const JAR_HEIGHT = 2.06;

/** Hexagon with a flat face towards the camera (+z): vertices at ±30°. */
const HEX_START = -Math.PI / 6;
const APOTHEM = Math.cos(Math.PI / 6);

function hexBodyProfile() {
  return [
    [0, 0],
    [R * 0.9, 0],
    [R, 0.05],
    [R, BODY_H],
    [R * 0.9, BODY_H + 0.1],
    [0.66, BODY_H + 0.16],
  ].map(([x, y]) => new THREE.Vector2(x, y));
}

/**
 * The heaped top of the contents: a grid clipped to the jar's hexagon, raised into a soft, uneven mound.
 * Built at y=0 with unit height so the fill group's scale.y can raise and lower it.
 */
function moundGeometry(radius: number, peak: number, roughness: number) {
  const g = new THREE.PlaneGeometry(radius * 2, radius * 2, 56, 56);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  const axes = [0, 1, 2].map((i) => {
    const a = (i * Math.PI) / 3; // face normals of a hexagon with a face towards +z
    return new THREE.Vector2(Math.sin(a), Math.cos(a));
  });
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const p = new THREE.Vector2(v.x, v.z);
    const d = Math.max(...axes.map((ax) => Math.abs(p.dot(ax)))) / (radius * APOTHEM);
    if (d > 1) p.multiplyScalar(1 / d);
    const t = Math.min(1, d);
    const noise =
      Math.sin(p.x * 13.1 + p.y * 7.7) * 0.5 + Math.sin(p.x * 23.3 - p.y * 19.1) * 0.3 + Math.sin(p.x * 41 + p.y * 37) * 0.2;
    const y = peak * Math.pow(1 - t, 1.6) + noise * roughness * (1 - t * 0.6);
    pos.setXYZ(i, p.x, y, p.y);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Temporary procedural jar used until the brand supplies a GLB.
 * Built with the bottom at y=0; callers recentre it. `hq` switches on refractive glass (heavier, for capable GPUs).
 */
export const Jar = forwardRef<THREE.Group, {
  label: THREE.Texture;
  labelMaterial?: THREE.Texture | null;
  fillMap: THREE.Texture | null;
  fillColor: string;
  content: JarContent;
  fill?: number;
  fillRef?: React.Ref<THREE.Group>;
  hq?: boolean;
}>(function Jar({ label, labelMaterial, fillMap, fillColor, content, fill = 0.9, fillRef, hq = false }, ref) {
  const glassGeo = useMemo(() => new THREE.LatheGeometry(hexBodyProfile(), 6, HEX_START, Math.PI * 2), []);
  const neckGeo = useMemo(
    () => new THREE.LatheGeometry([new THREE.Vector2(0.66, BODY_H + 0.16), new THREE.Vector2(0.62, LID_Y - 0.02)], 64),
    [],
  );
  const labelGeo = useMemo(() => {
    const r = R * 1.008;
    return new THREE.LatheGeometry([new THREE.Vector2(r, 0.28), new THREE.Vector2(r, 1.33)], 3, -Math.PI / 2, Math.PI);
  }, []);
  const fillGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(R * 0.955, R * 0.94, 1, 6, 1, false, HEX_START);
    g.translate(0, 0.5, 0);
    return g;
  }, []);
  // ghee settles flat; powders heap; pastes sit in a soft swell
  const mound = useMemo(
    () => moundGeometry(R * 0.955, content === "powder" ? 0.09 : content === "paste" ? 0.04 : 0.0, content === "powder" ? 0.006 : 0.003),
    [content],
  );
  const knurl = useMemo(() => knurlNormalMap(), []);

  const fillMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: fillColor,
        map: fillMap,
        bumpMap: content === "ghee" ? null : fillMap,
        bumpScale: content === "powder" ? 2.5 : 1,
        roughness: content === "powder" ? 0.92 : content === "ghee" ? 0.18 : 0.5,
        clearcoat: content === "ghee" ? 1 : content === "paste" ? 0.35 : 0,
        metalness: 0,
      }),
    [fillColor, fillMap, content],
  );
  const labelMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        map: label,
        roughness: labelMaterial ? 1 : 0.45,
        metalness: labelMaterial ? 1 : 0,
        roughnessMap: labelMaterial ?? null,
        metalnessMap: labelMaterial ?? null,
        clearcoat: 0.4,
        clearcoatRoughness: 0.4,
        envMapIntensity: 1.4,
        flatShading: true,
      }),
    [label, labelMaterial],
  );
  const goldMat = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: "#d9b25e", metalness: 1, roughness: 0.2, clearcoat: 0.3, envMapIntensity: 1.7 }),
    [],
  );
  const goldKnurl = useMemo(() => {
    const m = goldMat.clone();
    m.normalMap = knurl;
    m.normalScale = new THREE.Vector2(0.6, 0.6);
    return m;
  }, [goldMat, knurl]);

  return (
    <group ref={ref}>
      <group position={[0, 0.05, 0]} scale={[1, Math.max(0.02, fill * BODY_H), 1]} ref={fillRef}>
        <mesh geometry={fillGeo} material={fillMat} />
        <mesh geometry={mound} material={fillMat} position={[0, 1, 0]} />
      </group>
      <mesh geometry={glassGeo} renderOrder={2}>
        {hq ? (
          <MeshTransmissionMaterial
            color="#fffaf2"
            transmission={1}
            thickness={0.12}
            roughness={0.03}
            ior={1.48}
            chromaticAberration={0.025}
            anisotropicBlur={0.04}
            distortion={0}
            samples={6}
            resolution={512}
            backside
            backsideThickness={0.05}
            clearcoat={1}
            clearcoatRoughness={0.02}
            envMapIntensity={1.8}
            flatShading
          />
        ) : (
          <meshPhysicalMaterial
            color="#fffaf2"
            transparent
            opacity={0.16}
            roughness={0.03}
            metalness={0}
            clearcoat={1}
            clearcoatRoughness={0.02}
            envMapIntensity={2.6}
            depthWrite={false}
            flatShading
            side={THREE.DoubleSide}
          />
        )}
      </mesh>
      <mesh geometry={neckGeo} renderOrder={2}>
        <meshPhysicalMaterial color="#fffaf2" transparent opacity={0.2} roughness={0.03} clearcoat={1} envMapIntensity={2.4} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={labelGeo} material={labelMat} />
      {/* polished gold lid with a knurled edge */}
      <group position={[0, LID_Y, 0]}>
        <mesh position={[0, 0.14, 0]} material={goldKnurl}>
          <cylinderGeometry args={[0.7, 0.7, 0.28, 128, 1, true]} />
        </mesh>
        <mesh position={[0, 0.285, 0]} rotation={[Math.PI / 2, 0, 0]} material={goldMat}>
          <torusGeometry args={[0.665, 0.035, 16, 96]} />
        </mesh>
        <mesh position={[0, 0.3, 0]} material={goldMat}>
          <cylinderGeometry args={[0.665, 0.665, 0.03, 96]} />
        </mesh>
        <mesh position={[0, 0.0, 0]} rotation={[Math.PI / 2, 0, 0]} material={goldMat}>
          <torusGeometry args={[0.7, 0.02, 10, 96]} />
        </mesh>
      </group>
    </group>
  );
});
