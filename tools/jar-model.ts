import * as THREE from 'three';

/**
 * Authoring source for public/models/jar.glb: the glass jar of Ammima's Garam Masala,
 * built from simple shapes with a canvas-drawn label. The website loads the exported GLB;
 * this file only runs in tools/export-jar.html when the model needs regenerating.
 *
 * Rendering hints the glTF format cannot express (draw order, environment strength)
 * are stored in userData, which the exporter writes as glTF "extras" and GLTFLoader
 * reads back into userData. src/scene.ts applies them after loading.
 */

const BRAND = {
  ink: '#3d1a16',
  terracotta: '#9d3727',
  cream: '#f7ead0',
  mustard: '#d7a72b',
};

const drawLabel = (canvas: HTMLCanvasElement): void => {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);

  // Paper with a faint grain.
  ctx.fillStyle = BRAND.cream;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i += 1) {
    ctx.fillStyle = `rgba(120, 80, 40, ${Math.random() * 0.05})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }

  // Double border.
  ctx.strokeStyle = BRAND.terracotta;
  ctx.lineWidth = 6;
  ctx.strokeRect(22, 22, w - 44, h - 44);
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, w - 72, h - 72);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cx = w / 2;

  // Brand mark.
  ctx.fillStyle = BRAND.terracotta;
  ctx.beginPath();
  ctx.arc(cx, 112, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = BRAND.cream;
  ctx.font = '700 50px Fraunces, Georgia, serif';
  ctx.fillText('A', cx, 116);

  ctx.fillStyle = BRAND.ink;
  ctx.font = '700 30px "DM Sans", sans-serif';
  ctx.letterSpacing = '10px';
  ctx.fillText("AMMIMA'S", cx + 5, 186);
  ctx.letterSpacing = '0px';

  ctx.fillStyle = BRAND.terracotta;
  ctx.font = 'italic 600 104px Fraunces, Georgia, serif';
  ctx.fillText('Garam Masala', cx, 282);

  // Little rule with a star.
  ctx.strokeStyle = BRAND.mustard;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 190, 362);
  ctx.lineTo(cx - 30, 362);
  ctx.moveTo(cx + 30, 362);
  ctx.lineTo(cx + 190, 362);
  ctx.stroke();
  ctx.fillStyle = BRAND.mustard;
  ctx.font = '700 34px "DM Sans", sans-serif';
  ctx.fillText('✦', cx, 364);

  ctx.fillStyle = '#6b4a3c';
  ctx.font = '600 24px "DM Sans", sans-serif';
  ctx.letterSpacing = '6px';
  ctx.fillText('STONE-GROUND · 200 G', cx + 3, 424);
  ctx.letterSpacing = '0px';
};

const makeSpeckleTexture = (base: string, flecks: string[], size = 256): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < size * 9; i += 1) {
      ctx.fillStyle = flecks[i % flecks.length];
      const r = Math.random() * 1.8 + 0.4;
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
};

const named = <T extends THREE.Object3D>(object: T, name: string, renderOrder = 0): T => {
  object.name = name;
  if (renderOrder) object.userData.renderOrder = renderOrder;
  return object;
};

/** Builds the jar. Call after document.fonts.ready so the label uses the brand fonts. */
export const buildJar = (): THREE.Group => {
  const jar = new THREE.Group();
  jar.name = 'MasalaJar';

  // Glass body: a lathe profile with rounded base and a soft shoulder.
  const glassProfile = [
    new THREE.Vector2(0, -1.0),
    new THREE.Vector2(0.82, -1.0),
    new THREE.Vector2(0.92, -0.97),
    new THREE.Vector2(0.97, -0.88),
    new THREE.Vector2(0.98, 0.68),
    new THREE.Vector2(0.95, 0.82),
    new THREE.Vector2(0.86, 0.93),
    new THREE.Vector2(0.74, 0.99),
    new THREE.Vector2(0.72, 1.12),
  ];
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    name: 'Glass',
    color: 0xfff4e2,
    roughness: 0.04,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  glassMaterial.userData.envMapIntensity = 1.4;
  const glass = named(new THREE.Mesh(new THREE.LatheGeometry(glassProfile, 72), glassMaterial), 'Glass', 2);

  // Masala inside, with a gentle mound on top.
  const fillProfile = [
    new THREE.Vector2(0, -0.96),
    new THREE.Vector2(0.9, -0.96),
    new THREE.Vector2(0.93, -0.88),
    new THREE.Vector2(0.93, 0.5),
    new THREE.Vector2(0.7, 0.6),
    new THREE.Vector2(0.35, 0.66),
    new THREE.Vector2(0, 0.68),
  ];
  const masalaTexture = makeSpeckleTexture('#6a2410', ['#4a1a0b', '#9c4220', '#c07a32', '#2e1208', '#86341a']);
  masalaTexture.repeat.set(6, 2);
  const masalaMaterial = new THREE.MeshStandardMaterial({ name: 'Masala', map: masalaTexture, roughness: 1, metalness: 0 });
  masalaMaterial.userData.envMapIntensity = 0.45;
  const fill = named(new THREE.Mesh(new THREE.LatheGeometry(fillProfile, 64), masalaMaterial), 'Masala', 1);

  // Lid with a rim and a brass band.
  const lidMaterial = new THREE.MeshStandardMaterial({ name: 'Lid', color: 0x6b221e, roughness: 0.35, metalness: 0.25 });
  const lid = named(new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.82, 0.3, 72), lidMaterial), 'Lid');
  lid.position.y = 1.24;
  const lidTop = named(new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.8, 0.05, 72), lidMaterial), 'LidTop');
  lidTop.position.y = 1.415;
  const brass = new THREE.MeshStandardMaterial({ name: 'Brass', color: 0xc8962f, roughness: 0.3, metalness: 0.85 });
  const band = named(new THREE.Mesh(new THREE.TorusGeometry(0.815, 0.018, 8, 96), brass), 'BrassBand');
  band.rotation.x = Math.PI / 2;
  band.position.y = 1.12;

  // Twine wrapped twice around the neck.
  const twineMaterial = new THREE.MeshStandardMaterial({ name: 'Twine', color: 0xd9b98a, roughness: 0.95 });
  const twineGeometry = new THREE.TorusGeometry(0.745, 0.022, 8, 96);
  const twineA = named(new THREE.Mesh(twineGeometry, twineMaterial), 'TwineLower');
  twineA.rotation.x = Math.PI / 2;
  twineA.position.y = 1.03;
  const twineB = named(new THREE.Mesh(twineGeometry, twineMaterial), 'TwineUpper');
  twineB.rotation.x = Math.PI / 2;
  twineB.position.y = 1.075;

  // Paper label wrapped around the front of the jar.
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 1024;
  labelCanvas.height = 512;
  drawLabel(labelCanvas);
  const labelTexture = new THREE.CanvasTexture(labelCanvas);
  labelTexture.colorSpace = THREE.SRGBColorSpace;
  const arc = 2.05;
  const label = named(
    new THREE.Mesh(
      new THREE.CylinderGeometry(0.99, 0.99, 1.0, 64, 1, true, -arc / 2, arc),
      new THREE.MeshStandardMaterial({ name: 'Label', map: labelTexture, roughness: 0.85, metalness: 0 }),
    ),
    'Label',
    3,
  );
  label.position.y = -0.12;

  jar.add(fill, glass, label, lid, lidTop, band, twineA, twineB);
  return jar;
};
