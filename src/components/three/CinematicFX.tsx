"use client";

import { BlendFunction, KernelSize, ToneMappingMode, type DepthOfFieldEffect } from "postprocessing";
import { Bloom, ChromaticAberration, DepthOfField, EffectComposer, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useMemo, useRef } from "react";

/**
 * The camera finish: shallow depth of field on the jar, bloom on embers and gold highlights,
 * a touch of lens fringing, film grain and a vignette, then filmic tone mapping.
 * `level` 0 = off (lighter devices), 1 = bloom + grade only, 2 = everything.
 * The renderer's own tone mapping must be off when this is on (the ToneMapping pass replaces it).
 */
export function CinematicFX({
  level,
  focus,
  bokeh = 3,
  grain = 0.045,
}: {
  level: 0 | 1 | 2;
  /** World-space point to keep in focus; mutate it to follow a moving subject. */
  focus?: React.RefObject<THREE.Vector3>;
  bokeh?: number;
  grain?: number;
}) {
  const offset = useMemo(() => new THREE.Vector2(0.0007, 0.0005), []);
  const dof = useRef<DepthOfFieldEffect>(null);
  useFrame(() => {
    if (dof.current?.target && focus?.current) dof.current.target.copy(focus.current);
  });
  if (level === 0) return null;
  return (
    <EffectComposer multisampling={level === 2 ? 4 : 0} enableNormalPass={false}>
      {level === 2 ? (
        <DepthOfField ref={dof} target={[0, 0, 0]} worldFocusRange={1.7} focalLength={0.03} bokehScale={bokeh} resolutionScale={0.5} />
      ) : (
        <></>
      )}
      <Bloom mipmapBlur intensity={0.45} luminanceThreshold={0.72} luminanceSmoothing={0.2} kernelSize={KernelSize.LARGE} />
      {level === 2 ? <ChromaticAberration offset={offset} radialModulation modulationOffset={0.35} /> : <></>}
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.26} darkness={0.8} />
      <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={grain} />
    </EffectComposer>
  );
}
