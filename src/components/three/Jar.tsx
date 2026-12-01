"use client";

import * as THREE from "three";
import { forwardRef, useMemo } from "react";
import { jarProfile } from "./geometries";

export type JarContent = "powder" | "ghee" | "paste";

export const JAR_HEIGHT = 1.98;
const LABEL_ARC = Math.PI * 1.22;

/**
 * Temporary procedural jar used until the brand supplies a GLB.
 * Built bottom at y=0; the wrapper recentres it.
 */
export const Jar = forwardRef<THREE.Group, {
  label: THREE.Texture;
  fillMap: THREE.Texture | null;
  fillColor: string;
  content: JarContent;
  fill?: number;
  lidColor?: string;
  fillRef?: React.Ref<THREE.Mesh>;
}>(function Jar({ label, fillMap, fillColor, content, fill = 0.86, lidColor = "#a62020", fillRef }, ref) {
  const lathe = useMemo(() => new THREE.LatheGeometry(jarProfile(), 72), []);
  const labelGeo = useMemo(
    () => new THREE.CylinderGeometry(0.772, 0.772, 0.92, 96, 1, true, -LABEL_ARC / 2, LABEL_ARC),
    [],
  );
  const fillGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.735, 0.7, 1, 64, 1);
    g.translate(0, 0.5, 0);
    return g;
  }, []);

  const fillMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      color: fillColor,
      map: fillMap,
      roughness: content === "powder" ? 0.95 : content === "ghee" ? 0.28 : 0.55,
      metalness: 0,
    });
    return m;
  }, [fillColor, fillMap, content]);
  const labelMat = useMemo(() => new THREE.MeshStandardMaterial({ map: label, roughness: 0.78, side: THREE.FrontSide }), [label]);

  return (
    <group ref={ref}>
      {/* contents */}
      <mesh
        geometry={fillGeo}
        material={fillMat}
        position={[0, 0.06, 0]}
        scale={[1, Math.max(0.02, fill * 1.38), 1]}
        ref={fillRef}
      />
      {/* glass */}
      <mesh geometry={lathe} renderOrder={2}>
        <meshPhysicalMaterial
          color="#fff8ee"
          transparent
          opacity={0.22}
          roughness={0.04}
          metalness={0}
          clearcoat={1}
          clearcoatRoughness={0.05}
          envMapIntensity={2.2}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* paper label */}
      <mesh geometry={labelGeo} material={labelMat} position={[0, 0.74, 0]} />
      {/* lid */}
      <group position={[0, 1.64, 0]}>
        <mesh position={[0, 0.17, 0]}>
          <cylinderGeometry args={[0.655, 0.655, 0.34, 72]} />
          <meshStandardMaterial color={lidColor} roughness={0.36} metalness={0.25} />
        </mesh>
        <mesh position={[0, 0.345, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.6, 0.022, 10, 72]} />
          <meshStandardMaterial color="#e5ac26" roughness={0.3} metalness={0.8} />
        </mesh>
        <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.655, 0.018, 8, 72]} />
          <meshStandardMaterial color="#e5ac26" roughness={0.3} metalness={0.8} />
        </mesh>
      </group>
    </group>
  );
});
