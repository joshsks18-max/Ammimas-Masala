"use client";

import * as THREE from "three";
import { useMemo } from "react";
import type { SwarmGroup } from "./Swarm";
import {
  chilliGeometry,
  corianderGeometry,
  dropletGeometry,
  garlicGeometry,
  leafGeometry,
  rootGeometry,
  seedGeometry,
} from "./geometries";

/** Floating ingredient pieces for each product, shared by the homepage stage and the poster renders. */
export function useIngredientSets(quality: 0 | 1 | 2) {
  return useMemo(() => {
    const std = (roughness: number) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0 });
    const phys = (roughness: number) =>
      new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness, clearcoat: 0.6, clearcoatRoughness: 0.4, side: THREE.DoubleSide });
    const mats = {
      dried: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.25 }),
      glossy: phys(0.35),
      leaf: phys(0.45),
      matte: std(0.85),
      ghee: new THREE.MeshPhysicalMaterial({ color: "#f0b93c", roughness: 0.15, clearcoat: 1, emissive: "#6b3c00", emissiveIntensity: 0.25, vertexColors: true }),
    };
    const dried = [0, 1, 2].map((s) => chilliGeometry({ body: "#a8180e", stem: "#3e3a1c", seed: 3 + s, bend: 0.12 + s * 0.06, wrinkle: 0.14 }));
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
    const n = (x: number) => Math.max(2, Math.round(x * (quality === 0 ? 0.55 : 1)));
    return {
      hero: dried.map((d) => g(d, mats.dried, n(5), [0.7, 1.05])),
      byIngredient: {
        ghee: [g(drop, mats.ghee, n(16), [0.6, 1.3])],
        masala: [g(curry, mats.leaf, n(10), [0.8, 1.2]), g(cumin, mats.matte, n(26), [0.9, 1.4]), g(pepper, mats.matte, n(18), [0.9, 1.3]), g(cinnamon, mats.matte, n(4), [0.8, 1])],
        turmeric: [g(turmeric, mats.matte, n(9), [0.9, 1.3])],
        chilli: [g(dried[0], mats.dried, n(7), [0.7, 1]), g(dried[1], mats.dried, n(5), [0.6, 0.9]), g(dried[2], mats.dried, n(6), [0.7, 1])],
        gingergarlic: [g(garlic, mats.glossy, n(12), [0.9, 1.3]), g(ginger, mats.matte, n(7), [0.9, 1.2])],
        green: [g(green, mats.glossy, n(7), [0.7, 1]), g(cori, mats.leaf, n(10), [0.9, 1.3]), g(garlic, mats.glossy, n(4), [0.8, 1]), g(ginger, mats.matte, n(3), [0.8, 1])],
      } as Record<string, SwarmGroup[]>,
    };
  }, [quality]);
}
