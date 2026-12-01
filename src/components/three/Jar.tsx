"use client";

import * as THREE from "three";
import { forwardRef, useMemo } from "react";

export type JarContent = "powder" | "ghee" | "paste";

/** Circumradius of the hexagonal body; each flat face is this wide. */
const R = 0.8;
const BODY_H = 1.5;
const LID_Y = 1.7;
export const JAR_HEIGHT = 2.06;

/** Hexagon with a flat face towards the camera (+z): vertices at ±30°. */
const HEX_START = -Math.PI / 6;

function hexBodyProfile() {
  // bottom → wall → chamfered shoulder → neck start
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
 * Temporary procedural jar used until the brand supplies a GLB.
 * Built with the bottom at y=0; callers recentre it.
 */
export const Jar = forwardRef<THREE.Group, {
  label: THREE.Texture;
  fillMap: THREE.Texture | null;
  fillColor: string;
  content: JarContent;
  fill?: number;
  fillRef?: React.Ref<THREE.Mesh>;
}>(function Jar({ label, fillMap, fillColor, content, fill = 0.9, fillRef }, ref) {
  const glassGeo = useMemo(() => new THREE.LatheGeometry(hexBodyProfile(), 6, HEX_START, Math.PI * 2), []);
  const neckGeo = useMemo(
    () => new THREE.LatheGeometry([new THREE.Vector2(0.66, BODY_H + 0.16), new THREE.Vector2(0.62, LID_Y - 0.02)], 64),
    [],
  );
  // Label: three flat panels on the front three faces (left side, front, right side).
  const labelGeo = useMemo(() => {
    const r = R * 1.008;
    return new THREE.LatheGeometry([new THREE.Vector2(r, 0.28), new THREE.Vector2(r, 1.33)], 3, -Math.PI / 2, Math.PI);
  }, []);
  const fillGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(R * 0.955, R * 0.94, 1, 6, 1, false, HEX_START);
    g.translate(0, 0.5, 0);
    return g;
  }, []);

  const fillMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: fillColor,
        map: fillMap,
        roughness: content === "powder" ? 0.95 : content === "ghee" ? 0.28 : 0.55,
        metalness: 0,
        flatShading: true,
      }),
    [fillColor, fillMap, content],
  );
  const labelMat = useMemo(
    () => new THREE.MeshPhysicalMaterial({ map: label, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.35, flatShading: true }),
    [label],
  );
  const goldMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#d9b25e", metalness: 1, roughness: 0.22, envMapIntensity: 1.6 }),
    [],
  );

  return (
    <group ref={ref}>
      <mesh geometry={fillGeo} material={fillMat} position={[0, 0.05, 0]} scale={[1, Math.max(0.02, fill * BODY_H), 1]} ref={fillRef} />
      <mesh geometry={glassGeo} renderOrder={2}>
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
      </mesh>
      <mesh geometry={neckGeo} renderOrder={2}>
        <meshPhysicalMaterial color="#fffaf2" transparent opacity={0.2} roughness={0.03} clearcoat={1} envMapIntensity={2.4} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={labelGeo} material={labelMat} />
      {/* polished gold lid */}
      <group position={[0, LID_Y, 0]}>
        <mesh position={[0, 0.14, 0]} material={goldMat}>
          <cylinderGeometry args={[0.7, 0.7, 0.28, 96]} />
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
