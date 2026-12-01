/**
 * Shared, mutable scroll state for the homepage stage. Written by ScrollTrigger, read every frame by the scene.
 * Timeline units: 0–1 hero, 1–2 chilli → powder → jar, 2–8 six products, 8–9 offer.
 */
export const stage = { t: 0, px: 0, py: 0, quality: 1 as 0 | 1 | 2, offerAt: 8, spread: 1 };

export const ACT = { hero: 0, transform: 1, products: 2, offer: 8, end: 9 } as const;

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
