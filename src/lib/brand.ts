// Brand assets named in the Dec 2026 brief. None were in the supplied archive, so each slot is empty
// and the layout falls back without them. Put the approved file in public/brand/ and set the path here.
// Do not substitute a look-alike: these need the owner's likeness and packaging approval.
export const brandAssets: {
  /** Illustrated Ammima emblem for the navigation (SVG preferred). */
  emblem: { src: string; alt: string } | null;
  /** Menu-inspired AI portrait for the family story. Needs likeness approval. */
  portrait: { src: string; alt: string; width: number; height: number } | null;
  /** Separate headset character for Ammima AI (launcher not built yet). */
  assistantCharacter: { src: string; alt: string } | null;
  /** Warm breakfast photograph for the hero. Hotspot positions are percentages of the image. */
  breakfastPhoto: { src: string; alt: string; width: number; height: number; hotspots: { ghee: [number, number]; podi: [number, number] } } | null;
} = {
  emblem: null,
  portrait: null,
  assistantCharacter: null,
  breakfastPhoto: null,
};

export const INSTAGRAM_URL = "https://www.instagram.com/ammimas_masala/";
