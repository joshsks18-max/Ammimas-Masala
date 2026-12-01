import * as THREE from "three";

export type LabelSpec = { name: string; labelColor: string; accent: string; sizeText?: string };

let fontsReady: Promise<unknown> | null = null;
export function ensureFonts() {
  fontsReady ??= Promise.all([
    document.fonts.load('600 80px "Cormorant Garamond"'),
    document.fonts.load('italic 500 80px "Cormorant Garamond"'),
    document.fonts.load('700 40px "Manrope Variable"'),
  ]).catch(() => undefined);
  return fontsReady;
}

/** Pulli-kolam band: a row of dots with looping strokes around them, the threshold pattern of Tamil homes. */
function kolamBand(ctx: CanvasRenderingContext2D, y: number, w: number, h: number, ink: string, bg: string) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, y, w, h);
  const step = h * 0.9;
  const cy = y + h / 2;
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = Math.max(2, h * 0.06);
  for (let x = step / 2; x < w + step; x += step) {
    ctx.beginPath();
    ctx.arc(x, cy, h * 0.07, 0, Math.PI * 2);
    ctx.fill();
    // petal loops between neighbouring dots
    ctx.beginPath();
    const r = step * 0.36;
    ctx.moveTo(x, cy - r);
    ctx.quadraticCurveTo(x + r, cy - r, x + r, cy);
    ctx.quadraticCurveTo(x + r, cy + r, x, cy + r);
    ctx.quadraticCurveTo(x - r, cy + r, x - r, cy);
    ctx.quadraticCurveTo(x - r, cy - r, x, cy - r);
    ctx.stroke();
  }
}

function fitText(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, maxW: number, start: number) {
  let px = start;
  ctx.font = font(px);
  while (ctx.measureText(text).width > maxW && px > 10) {
    px -= 2;
    ctx.font = font(px);
  }
  return px;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function makeLabelTexture(spec: LabelSpec, width = 1536) {
  const height = Math.round(width / 3.33);
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d")!;

  // paper
  ctx.fillStyle = spec.labelColor;
  ctx.fillRect(0, 0, width, height);
  const img = ctx.getImageData(0, 0, width, height);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 10;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);

  const band = height * 0.13;
  kolamBand(ctx, 0, width, band, "#fff5e5", spec.accent);
  kolamBand(ctx, height - band, width, band, "#fff5e5", spec.accent);

  const cx = width / 2;
  const ink = "#281a12";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Brand wordmark
  ctx.fillStyle = spec.accent;
  ctx.font = `600 ${height * 0.17}px "Cormorant Garamond", Georgia, serif`;
  ctx.fillText("Ammima's Masala", cx, band + height * 0.21);

  // thin rules either side of the city line
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2;
  const ry = band + height * 0.27;
  ctx.beginPath();
  ctx.moveTo(cx - width * 0.2, ry);
  ctx.lineTo(cx - width * 0.07, ry);
  ctx.moveTo(cx + width * 0.07, ry);
  ctx.lineTo(cx + width * 0.2, ry);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = ink;
  ctx.font = `700 ${height * 0.045}px "Manrope Variable", sans-serif`;
  ctx.fillText("CHENNAI", cx, ry + height * 0.016);

  // Product name, exactly as supplied, wrapped to two lines if needed
  const maxW = width * 0.42;
  const font = (px: number) => `italic 500 ${px}px "Cormorant Garamond", Georgia, serif`;
  ctx.font = font(height * 0.13);
  let lines = wrap(ctx, spec.name, maxW);
  if (lines.length > 2) {
    fitText(ctx, spec.name, font, maxW * 2, height * 0.11);
    lines = wrap(ctx, spec.name, maxW);
  }
  const lh = parseFloat(ctx.font.match(/(\d+(\.\d+)?)px/)![1]) * 1.02;
  const top = band + height * 0.45 + (lines.length === 1 ? lh * 0.35 : 0);
  lines.slice(0, 3).forEach((l, i) => ctx.fillText(l, cx, top + i * lh));

  if (spec.sizeText) {
    ctx.font = `700 ${height * 0.06}px "Manrope Variable", sans-serif`;
    ctx.fillStyle = spec.accent;
    ctx.fillText(spec.sizeText, cx, height - band - height * 0.05);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Fine grain for powder/paste contents. */
export function grainTexture(base: string, deep: string, size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const d = new THREE.Color(deep);
  for (let i = 0; i < size * size * 0.35; i++) {
    const a = Math.random() * 0.45;
    ctx.fillStyle = `rgba(${(d.r * 255) | 0},${(d.g * 255) | 0},${(d.b * 255) | 0},${a})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}
