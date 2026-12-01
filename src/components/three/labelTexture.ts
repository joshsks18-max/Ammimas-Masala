import * as THREE from "three";

/**
 * The jar label: black stock with gold foil borders, corner flourishes and floral side panels.
 * One canvas covers three faces of the hexagonal jar: left side panel, front panel, right side panel.
 */
export type LabelSpec = { name: string; slug: string; sizeText?: string };

let fontsReady: Promise<unknown> | null = null;
export function ensureFonts() {
  fontsReady ??= Promise.all([
    document.fonts.load('600 80px "Cormorant Garamond"'),
    document.fonts.load('italic 500 80px "Cormorant Garamond"'),
    document.fonts.load('700 40px "Manrope Variable"'),
  ]).catch(() => undefined);
  return fontsReady;
}

/** Product-name colour on the black label, and which ingredient illustration to draw. */
export const LABEL_STYLE: Record<string, { accent: string; art: Art }> = {
  "homemade-ghee": { accent: "#f2c14e", art: "ghee" },
  "all-in-one-curry-masala": { accent: "#e8823a", art: "masala" },
  "organic-turmeric-powder": { accent: "#f6bd1f", art: "turmeric" },
  "signature-chilli-powder": { accent: "#e3261c", art: "chilli" },
  "ginger-garlic-paste": { accent: "#efe1bb", art: "gingergarlic" },
  "green-chilli-coriander-ginger-garlic-paste": { accent: "#86c74a", art: "green" },
};
type Art = "ghee" | "masala" | "turmeric" | "chilli" | "gingergarlic" | "green";

const INK = "#0f0d0c";
const CREAM = "#f4e7c8";

function gold(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, "#8f6a26");
  g.addColorStop(0.3, "#f3d68c");
  g.addColorStop(0.55, "#b8893a");
  g.addColorStop(0.8, "#f6e2a6");
  g.addColorStop(1, "#9a7330");
  return g;
}

function flower(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, petals = 5) {
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < petals; i++) {
    ctx.rotate((Math.PI * 2) / petals);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.55, r * 0.32, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, angle: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.32, len, 0);
  ctx.quadraticCurveTo(len * 0.5, len * 0.32, 0, 0);
  ctx.fill();
  ctx.restore();
}

/** Curling corner flourish, drawn for the top-left corner and mirrored by the caller. */
function cornerFlourish(ctx: CanvasRenderingContext2D, s: number) {
  ctx.lineWidth = s * 0.035;
  ctx.beginPath();
  ctx.moveTo(0, s);
  ctx.bezierCurveTo(0, s * 0.35, s * 0.35, 0, s, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s * 0.15, s * 0.72);
  ctx.bezierCurveTo(s * 0.2, s * 0.42, s * 0.42, s * 0.2, s * 0.72, s * 0.15);
  ctx.stroke();
  leaf(ctx, s * 0.3, s * 0.3, s * 0.42, -Math.PI / 4);
  leaf(ctx, s * 0.12, s * 0.55, s * 0.3, Math.PI * 0.42);
  leaf(ctx, s * 0.55, s * 0.12, s * 0.3, -Math.PI * 0.08);
  flower(ctx, s * 0.27, s * 0.27, s * 0.22);
}

/** A climbing vine with leaves and three flowers, for the side panels. */
function vine(ctx: CanvasRenderingContext2D, cx: number, top: number, bottom: number, w: number) {
  const h = bottom - top;
  ctx.lineWidth = w * 0.02;
  ctx.beginPath();
  ctx.moveTo(cx, bottom);
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    ctx.lineTo(cx + Math.sin(t * Math.PI * 3) * w * 0.12, bottom - t * h);
  }
  ctx.stroke();
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    const x = cx + Math.sin(t * Math.PI * 3) * w * 0.12;
    const y = bottom - t * h;
    const side = i % 2 ? 1 : -1;
    leaf(ctx, x, y, w * 0.15, side > 0 ? -0.5 : Math.PI + 0.5);
  }
  [0.2, 0.52, 0.84].forEach((t) => flower(ctx, cx + Math.sin(t * Math.PI * 3) * w * 0.12, bottom - t * h, w * 0.1));
}

// ---------- ingredient illustrations (drawn centred at 0,0 in a box of size s) ----------

function pod(ctx: CanvasRenderingContext2D, s: number, body: [string, string], stem: string, bend: number) {
  const g = ctx.createLinearGradient(0, -s * 0.1, 0, s * 0.1);
  g.addColorStop(0, body[0]);
  g.addColorStop(1, body[1]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-s * 0.42, 0);
  ctx.bezierCurveTo(-s * 0.2, -s * 0.13, s * 0.15, -s * 0.1 + bend, s * 0.48, s * 0.1 + bend);
  ctx.bezierCurveTo(s * 0.15, s * 0.02 + bend, -s * 0.2, s * 0.12, -s * 0.42, s * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = s * 0.012;
  ctx.beginPath();
  ctx.moveTo(-s * 0.3, -s * 0.045);
  ctx.bezierCurveTo(-s * 0.1, -s * 0.09, s * 0.12, -s * 0.06 + bend, s * 0.3, s * 0.02 + bend);
  ctx.stroke();
  ctx.fillStyle = stem;
  ctx.beginPath();
  ctx.ellipse(-s * 0.43, s * 0.025, s * 0.045, s * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = stem;
  ctx.lineWidth = s * 0.025;
  ctx.beginPath();
  ctx.moveTo(-s * 0.46, s * 0.01);
  ctx.quadraticCurveTo(-s * 0.56, -s * 0.06, -s * 0.52, -s * 0.13);
  ctx.stroke();
}

function goldSprig(ctx: CanvasRenderingContext2D, s: number, flip = 1) {
  ctx.save();
  ctx.scale(flip, 1);
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = s * 0.012;
  ctx.beginPath();
  ctx.moveTo(-s * 0.05, s * 0.18);
  ctx.quadraticCurveTo(-s * 0.3, s * 0.05, -s * 0.48, -s * 0.12);
  ctx.stroke();
  leaf(ctx, -s * 0.2, s * 0.09, s * 0.14, -2.4);
  leaf(ctx, -s * 0.32, s * 0.0, s * 0.14, -2.1);
  leaf(ctx, -s * 0.42, -s * 0.07, s * 0.13, -2.6);
  flower(ctx, -s * 0.48, -s * 0.14, s * 0.07);
  ctx.restore();
}

function drawArt(ctx: CanvasRenderingContext2D, art: Art, s: number, goldFill: CanvasGradient | string, mask = false) {
  ctx.save();
  ctx.fillStyle = goldFill;
  goldSprig(ctx, s, 1);
  ctx.fillStyle = goldFill;
  goldSprig(ctx, s, -1);
  ctx.restore();
  if (mask) return;
  switch (art) {
    case "chilli":
      ctx.save();
      ctx.rotate(-0.18);
      pod(ctx, s * 0.9, ["#e0301f", "#7e0d08"], "#5f7a2a", s * 0.02);
      ctx.translate(s * 0.04, s * 0.1);
      pod(ctx, s * 0.85, ["#c9221a", "#6a0905"], "#5f7a2a", s * 0.04);
      ctx.restore();
      break;
    case "green":
      ctx.save();
      ctx.rotate(-0.15);
      pod(ctx, s * 0.9, ["#7fbf3a", "#2f6a14"], "#4c6b1f", s * 0.03);
      ctx.restore();
      ctx.fillStyle = "#5ea23a";
      for (let i = 0; i < 5; i++) {
        const a = -0.9 + i * 0.45;
        ctx.beginPath();
        ctx.arc(s * 0.22 + Math.cos(a) * s * 0.1, s * 0.08 + Math.sin(a) * s * 0.1, s * 0.06, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case "ghee": {
      const g = ctx.createRadialGradient(-s * 0.05, -s * 0.05, s * 0.02, 0, 0, s * 0.25);
      g.addColorStop(0, "#fff0b8");
      g.addColorStop(0.5, "#f2c14e");
      g.addColorStop(1, "#a8701a");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.26);
      ctx.bezierCurveTo(s * 0.16, -s * 0.05, s * 0.2, s * 0.08, 0, s * 0.18);
      ctx.bezierCurveTo(-s * 0.2, s * 0.08, -s * 0.16, -s * 0.05, 0, -s * 0.26);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      ctx.beginPath();
      ctx.ellipse(-s * 0.05, -s * 0.02, s * 0.025, s * 0.06, -0.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "turmeric":
      [
        [-s * 0.12, 0, 0.5],
        [s * 0.1, s * 0.04, -0.4],
      ].forEach(([x, y, r]) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(r);
        const g = ctx.createLinearGradient(0, -s * 0.06, 0, s * 0.06);
        g.addColorStop(0, "#d58a2a");
        g.addColorStop(1, "#7a4214");
        ctx.fillStyle = g;
        for (let k = 0; k < 3; k++) {
          ctx.beginPath();
          ctx.ellipse(k * s * 0.09 - s * 0.09, Math.sin(k) * s * 0.02, s * 0.075, s * 0.05, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#f4a51c";
        ctx.beginPath();
        ctx.arc(s * 0.12, 0, s * 0.035, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
      break;
    case "masala":
      ctx.fillStyle = "#3f7a2a";
      for (let i = 0; i < 5; i++) leaf(ctx, -s * 0.3 + i * s * 0.12, -s * 0.02 + (i % 2 ? -1 : 1) * s * 0.02, s * 0.16, i % 2 ? -1.9 : -1.2);
      ctx.fillStyle = "#7a3f1c";
      ctx.save();
      ctx.translate(s * 0.18, s * 0.06);
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(s * 0.03, s * 0.025);
        ctx.lineTo(s * 0.11, 0);
        ctx.lineTo(s * 0.03, -s * 0.025);
        ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = "#5a3a1e";
      [[-s * 0.1, s * 0.1], [-s * 0.02, s * 0.12], [s * 0.05, s * 0.14]].forEach(([x, y]) => {
        ctx.beginPath();
        ctx.ellipse(x, y, s * 0.025, s * 0.012, 0.4, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    case "gingergarlic": {
      const g = ctx.createRadialGradient(-s * 0.08, -s * 0.06, s * 0.02, -s * 0.06, 0, s * 0.18);
      g.addColorStop(0, "#fffaf0");
      g.addColorStop(1, "#d8c29c");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-s * 0.06, -s * 0.2);
      ctx.bezierCurveTo(s * 0.12, -s * 0.05, s * 0.1, s * 0.14, -s * 0.06, s * 0.15);
      ctx.bezierCurveTo(-s * 0.22, s * 0.14, -s * 0.24, -s * 0.05, -s * 0.06, -s * 0.2);
      ctx.fill();
      ctx.strokeStyle = "rgba(150,110,70,0.6)";
      ctx.lineWidth = s * 0.008;
      [-0.12, -0.06, 0, 0.05].forEach((dx) => {
        ctx.beginPath();
        ctx.moveTo(-s * 0.06, -s * 0.18);
        ctx.quadraticCurveTo(s * dx, 0, -s * 0.06 + s * dx * 0.5, s * 0.14);
        ctx.stroke();
      });
      ctx.fillStyle = "#c79a5a";
      [[s * 0.16, s * 0.04, 0.3], [s * 0.24, -s * 0.02, -0.4], [s * 0.2, s * 0.1, 0.9]].forEach(([x, y, r]) => {
        ctx.beginPath();
        ctx.ellipse(x, y, s * 0.07, s * 0.04, r, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }
  }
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

/**
 * Material channels for the label, in the glTF layout three.js reads: G = roughness, B = metalness.
 * Gold foil is polished metal; the black stock and printed inks are satin paper.
 */
const MASK = { paper: "rgb(0,185,0)", ink: "rgb(0,150,0)", foil: "rgb(0,72,200)" };

function drawLabel(ctx: CanvasRenderingContext2D, W: number, H: number, spec: LabelSpec, mask: boolean) {
  const style = LABEL_STYLE[spec.slug] ?? LABEL_STYLE["signature-chilli-powder"];
  const panel = W / 3;

  if (mask) {
    ctx.fillStyle = MASK.paper;
    ctx.fillRect(0, 0, W, H);
  } else {
    // black stock with a faint warm grain
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, W, H);
    const img = ctx.getImageData(0, 0, W, H);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = Math.random() * 9;
      img.data[i] += n;
      img.data[i + 1] += n * 0.8;
      img.data[i + 2] += n * 0.6;
    }
    ctx.putImageData(img, 0, 0);
  }

  const g = mask ? MASK.foil : gold(ctx, 0, 0, W, H);
  ctx.strokeStyle = g;
  ctx.fillStyle = g;

  // borders: one outer frame per panel plus an inner hairline
  for (let p = 0; p < 3; p++) {
    const x = p * panel;
    const m = panel * 0.05;
    ctx.lineWidth = W * 0.0028;
    ctx.strokeRect(x + m, m, panel - 2 * m, H - 2 * m);
    ctx.lineWidth = W * 0.001;
    ctx.strokeRect(x + m * 1.6, m * 1.6, panel - 3.2 * m, H - 3.2 * m);
  }

  // side panels: climbing vines
  for (const p of [0, 2]) vine(ctx, p * panel + panel / 2, H * 0.12, H * 0.88, panel);

  // front panel
  const fx = panel;
  const cx = fx + panel / 2;
  const cs = panel * 0.2;
  const m = panel * 0.07;
  [
    [fx + m, m, 1, 1],
    [fx + panel - m, m, -1, 1],
    [fx + m, H - m, 1, -1],
    [fx + panel - m, H - m, -1, -1],
  ].forEach(([x, y, sx, sy]) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    cornerFlourish(ctx, cs);
    ctx.restore();
  });

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // brand wordmark
  ctx.fillStyle = mask ? MASK.ink : CREAM;
  ctx.font = `600 ${H * 0.085}px "Cormorant Garamond", Georgia, serif`;
  let wm = H * 0.085;
  while (ctx.measureText("Ammima's Masala").width > panel * 0.74 && wm > 10) {
    wm -= 2;
    ctx.font = `600 ${wm}px "Cormorant Garamond", Georgia, serif`;
  }
  ctx.fillText("Ammima's Masala", cx, H * 0.3);

  // divider: two gold rules and a flower
  ctx.strokeStyle = g;
  ctx.fillStyle = g;
  ctx.lineWidth = W * 0.0012;
  const dy = H * 0.355;
  ctx.beginPath();
  ctx.moveTo(cx - panel * 0.3, dy);
  ctx.lineTo(cx - panel * 0.05, dy);
  ctx.moveTo(cx + panel * 0.05, dy);
  ctx.lineTo(cx + panel * 0.3, dy);
  ctx.stroke();
  flower(ctx, cx, dy, H * 0.022, 6);

  // product name, exactly as supplied, in its own colour
  let px = H * 0.085;
  const nameFont = (n: number) => `600 ${n}px "Cormorant Garamond", Georgia, serif`;
  ctx.font = nameFont(px);
  let lines = wrap(ctx, spec.name, panel * 0.74);
  while (lines.length > 3 && px > 10) {
    px -= 2;
    ctx.font = nameFont(px);
    lines = wrap(ctx, spec.name, panel * 0.74);
  }
  const shadowBlur = H * 0.01;
  ctx.shadowColor = style.accent;
  ctx.shadowBlur = mask ? 0 : shadowBlur;
  ctx.fillStyle = mask ? MASK.ink : style.accent;
  const lh = px * 1.02;
  const nameTop = H * 0.45 + (lines.length === 1 ? lh * 0.4 : 0);
  lines.forEach((l, i) => ctx.fillText(l, cx, nameTop + i * lh));
  ctx.shadowBlur = 0;

  // ingredient illustration
  ctx.save();
  ctx.translate(cx, Math.min(H * 0.77, nameTop + lines.length * lh + H * 0.08));
  drawArt(ctx, style.art, panel * 0.42, g, mask);
  ctx.restore();

  if (spec.sizeText) {
    ctx.fillStyle = g;
    ctx.font = `700 ${H * 0.032}px "Manrope Variable", sans-serif`;
    ctx.fillText(spec.sizeText, cx, H * 0.9);
  }
}

function labelCanvas(spec: LabelSpec, width: number, mask: boolean) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = Math.round(width * 0.43);
  drawLabel(c.getContext("2d")!, c.width, c.height, spec, mask);
  return c;
}

/** Colour artwork for the label. */
export function makeLabelTexture(spec: LabelSpec, width = 2048) {
  const tex = new THREE.CanvasTexture(labelCanvas(spec, width, false));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Roughness (G) and metalness (B) for the label, so the gold foil reads as metal. Linear data, not colour. */
export function makeLabelMaterialMap(spec: LabelSpec, width = 1024) {
  const tex = new THREE.CanvasTexture(labelCanvas(spec, width, true));
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Normal map with fine vertical ridges for the knurled edge of the gold lid. */
export function knurlNormalMap(ridges = 180, width = 1024) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = 4;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(width, 4);
  for (let x = 0; x < width; x++) {
    const nx = Math.sin((x / width) * ridges * Math.PI * 2);
    for (let y = 0; y < 4; y++) {
      const i = (y * width + x) * 4;
      img.data[i] = 128 + nx * 90;
      img.data[i + 1] = 128;
      img.data[i + 2] = 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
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

/** Soft radial sprite used for glow and smoke billboards. */
export function softSprite(kind: "glow" | "smoke", size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  if (kind === "glow") {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  } else {
    for (let i = 0; i < 40; i++) {
      const x = size / 2 + (Math.random() - 0.5) * size * 0.5;
      const y = size / 2 + (Math.random() - 0.5) * size * 0.5;
      const r = size * (0.12 + Math.random() * 0.22);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(255,255,255,0.10)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
