import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * The hero scene: one glass jar of masala that turns gently towards the
 * pointer, with whole spices and golden dust drifting around it.
 * Moving the pointer quickly "stirs" the spices (they swirl faster for a moment).
 */

export type SceneHandle = { dispose: () => void };

const BRAND = {
  ink: '#3d1a16',
  terracotta: '#9d3727',
  cream: '#f7ead0',
  mustard: '#d7a72b',
};

/* ---------- textures drawn on canvas (no image downloads) ---------- */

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

const makeRadialTexture = (inner: string, outer: string, size = 128): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, inner);
    gradient.addColorStop(1, outer);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

/* ---------- the jar ---------- */

const buildJar = (): { jar: THREE.Group; refreshLabel: () => void } => {
  const jar = new THREE.Group();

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
  const glass = new THREE.Mesh(
    new THREE.LatheGeometry(glassProfile, 72),
    new THREE.MeshPhysicalMaterial({
      color: 0xfff4e2,
      roughness: 0.04,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.26,
      envMapIntensity: 1.4,
      depthWrite: false,
    }),
  );
  glass.renderOrder = 2;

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
  const fill = new THREE.Mesh(
    new THREE.LatheGeometry(fillProfile, 64),
    new THREE.MeshStandardMaterial({ map: masalaTexture, roughness: 1, metalness: 0, envMapIntensity: 0.45 }),
  );
  fill.renderOrder = 1;

  // Lid with a rim and a little knurled band.
  const lidMaterial = new THREE.MeshStandardMaterial({ color: 0x6b221e, roughness: 0.35, metalness: 0.25 });
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.82, 0.3, 72), lidMaterial);
  lid.position.y = 1.24;
  const lidTop = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.8, 0.05, 72), lidMaterial);
  lidTop.position.y = 1.415;
  const brass = new THREE.MeshStandardMaterial({ color: 0xc8962f, roughness: 0.3, metalness: 0.85 });
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.815, 0.018, 8, 96), brass);
  band.rotation.x = Math.PI / 2;
  band.position.y = 1.12;

  // Twine wrapped twice around the neck.
  const twineMaterial = new THREE.MeshStandardMaterial({ color: 0xd9b98a, roughness: 0.95 });
  const twineA = new THREE.Mesh(new THREE.TorusGeometry(0.745, 0.022, 8, 96), twineMaterial);
  twineA.rotation.x = Math.PI / 2;
  twineA.position.y = 1.03;
  const twineB = twineA.clone();
  twineB.position.y = 1.075;

  // Paper label wrapped around the front of the jar.
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 1024;
  labelCanvas.height = 512;
  drawLabel(labelCanvas);
  const labelTexture = new THREE.CanvasTexture(labelCanvas);
  labelTexture.colorSpace = THREE.SRGBColorSpace;
  labelTexture.anisotropy = 4;
  const arc = 2.05;
  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.99, 0.99, 1.0, 64, 1, true, -arc / 2, arc),
    new THREE.MeshStandardMaterial({ map: labelTexture, roughness: 0.85, metalness: 0 }),
  );
  label.position.y = -0.12;
  label.renderOrder = 3;

  jar.add(fill, glass, label, lid, lidTop, band, twineA, twineB);

  const refreshLabel = (): void => {
    drawLabel(labelCanvas);
    labelTexture.needsUpdate = true;
  };
  return { jar, refreshLabel };
};

/* ---------- floating spices ---------- */

type Orbit = { angle: number; radius: number; height: number; speed: number; bob: number; spin: THREE.Vector3; scale: number };

const randomOrbit = (minR: number, maxR: number, scale: number): Orbit => ({
  angle: Math.random() * Math.PI * 2,
  radius: minR + Math.random() * (maxR - minR),
  height: -1.1 + Math.random() * 2.7,
  speed: 0.6 + Math.random() * 0.8,
  bob: Math.random() * Math.PI * 2,
  spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2),
  scale: scale * (0.7 + Math.random() * 0.6),
});

const makeStarAnise = (): THREE.BufferGeometry => {
  const shape = new THREE.Shape();
  const points = 8;
  for (let i = 0; i <= points * 2; i += 1) {
    const r = i % 2 === 0 ? 1 : 0.42;
    const a = (i / (points * 2)) * Math.PI * 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.25, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 });
  geometry.center();
  return geometry;
};

const buildSpices = (): { group: THREE.Group; update: (elapsed: number, swirl: number) => void } => {
  const group = new THREE.Group();
  const kinds: { geometry: THREE.BufferGeometry; material: THREE.Material; count: number; scale: number; stretch?: THREE.Vector3; minR: number; maxR: number }[] = [
    // Black peppercorns.
    { geometry: new THREE.IcosahedronGeometry(1, 1), material: new THREE.MeshStandardMaterial({ color: 0x2a1810, roughness: 0.85 }), count: 34, scale: 0.05, minR: 1.35, maxR: 2.7 },
    // Dried chilli flakes.
    { geometry: new THREE.TetrahedronGeometry(1, 0), material: new THREE.MeshStandardMaterial({ color: 0x9e1f16, roughness: 0.6 }), count: 34, scale: 0.05, stretch: new THREE.Vector3(1.4, 0.35, 1), minR: 1.3, maxR: 2.9 },
    // Green cardamom pods.
    { geometry: new THREE.SphereGeometry(1, 10, 8), material: new THREE.MeshStandardMaterial({ color: 0x7d8a3f, roughness: 0.7 }), count: 12, scale: 0.065, stretch: new THREE.Vector3(0.65, 1.5, 0.65), minR: 1.5, maxR: 2.6 },
    // Star anise.
    { geometry: makeStarAnise(), material: new THREE.MeshStandardMaterial({ color: 0x6a3018, roughness: 0.8 }), count: 6, scale: 0.13, minR: 1.6, maxR: 2.5 },
    // Cumin / fennel seeds.
    { geometry: new THREE.SphereGeometry(1, 8, 6), material: new THREE.MeshStandardMaterial({ color: 0xa47a3e, roughness: 0.8 }), count: 30, scale: 0.035, stretch: new THREE.Vector3(0.45, 1.6, 0.45), minR: 1.3, maxR: 2.8 },
  ];

  const dummy = new THREE.Object3D();
  const layers = kinds.map((kind) => {
    const mesh = new THREE.InstancedMesh(kind.geometry, kind.material, kind.count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    group.add(mesh);
    const orbits = Array.from({ length: kind.count }, () => randomOrbit(kind.minR, kind.maxR, kind.scale));
    return { mesh, orbits, stretch: kind.stretch ?? new THREE.Vector3(1, 1, 1) };
  });

  // Fine turmeric / chilli dust as points.
  const dustCount = 260;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustOrbits = Array.from({ length: dustCount }, () => randomOrbit(1.1, 3.2, 1));
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dust = new THREE.Points(
    dustGeometry,
    new THREE.PointsMaterial({
      size: 0.045,
      map: makeRadialTexture('rgba(231,170,52,1)', 'rgba(231,170,52,0)', 64),
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    }),
  );
  dust.frustumCulled = false;
  group.add(dust);

  const p = new THREE.Vector3();
  // Spices that drift directly in front of the label shrink out of the way so it stays readable.
  const labelClearance = (pos: THREE.Vector3): number => {
    if (pos.z < 0.4 || pos.y < -0.85 || pos.y > 0.6) return 1;
    return THREE.MathUtils.smoothstep(Math.abs(pos.x), 0.75, 1.25);
  };
  const place = (orbit: Orbit, elapsed: number, swirl: number, out: THREE.Vector3): void => {
    const angle = orbit.angle + swirl * orbit.speed;
    out.set(
      Math.cos(angle) * orbit.radius,
      orbit.height + Math.sin(elapsed * 0.8 + orbit.bob) * 0.12,
      Math.sin(angle) * orbit.radius * 0.75,
    );
  };

  const update = (elapsed: number, swirl: number): void => {
    layers.forEach(({ mesh, orbits, stretch }) => {
      orbits.forEach((orbit, index) => {
        place(orbit, elapsed, swirl, dummy.position);
        dummy.rotation.set(orbit.spin.x * elapsed, orbit.spin.y * elapsed, orbit.spin.z * elapsed);
        dummy.scale.copy(stretch).multiplyScalar(orbit.scale * labelClearance(dummy.position));
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
    dustOrbits.forEach((orbit, index) => {
      place(orbit, elapsed, swirl * 0.8, p);
      dustPositions[index * 3] = p.x;
      dustPositions[index * 3 + 1] = p.y;
      dustPositions[index * 3 + 2] = p.z;
    });
    dustGeometry.attributes.position.needsUpdate = true;
  };

  return { group, update };
};

/* ---------- scene ---------- */

export const createScene = (canvas: HTMLCanvasElement, onFirstFrame: () => void): SceneHandle => {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environment;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0.45, 7.4);
  camera.lookAt(0, 0.15, 0);

  scene.add(new THREE.HemisphereLight(0xfff0d6, 0x6b2a1c, 1.4));
  const key = new THREE.DirectionalLight(0xffe2b0, 2.6);
  key.position.set(-3.5, 5, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff9a4a, 2.2);
  rim.position.set(4, 2, -4);
  scene.add(rim);

  // Soft contact shadow under the jar.
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.4),
    new THREE.MeshBasicMaterial({ map: makeRadialTexture('rgba(61,26,22,0.45)', 'rgba(61,26,22,0)'), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.06;
  scene.add(shadow);

  const { jar, refreshLabel } = buildJar();
  const jarRig = new THREE.Group();
  jarRig.add(jar);
  scene.add(jarRig);
  // Redraw the label once the brand fonts have loaded.
  document.fonts?.ready.then(refreshLabel).catch(() => undefined);

  const spices = buildSpices();
  scene.add(spices.group);

  /* Pointer: track across the whole window so the jar follows the mouse anywhere in the hero. */
  const target = new THREE.Vector2();
  let lastX = 0;
  let lastY = 0;
  let stir = 0;
  const onPointerMove = (event: PointerEvent): void => {
    const nx = (event.clientX / window.innerWidth) * 2 - 1;
    const ny = (event.clientY / window.innerHeight) * 2 - 1;
    stir = Math.min(stir + Math.hypot(nx - lastX, ny - lastY) * 2.2, 3);
    lastX = nx;
    lastY = ny;
    target.set(nx, ny);
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  const resize = (): void => {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Pull the camera back on narrow canvases so the jar and spices always fit.
    camera.position.z = camera.aspect < 0.9 ? 7.4 / Math.max(camera.aspect, 0.55) * 0.9 : 7.4;
    camera.updateProjectionMatrix();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  const timer = new THREE.Timer();
  let swirl = 0;
  let firstFrame = true;
  const frame = (): void => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    const elapsed = timer.getElapsed();
    const ease = 1 - Math.exp(-dt * 3.2);

    // Jar turns gently towards the pointer, with a slow idle sway.
    const idle = Math.sin(elapsed * 0.4) * 0.12;
    jarRig.rotation.y += (target.x * 0.55 + idle - jarRig.rotation.y) * ease;
    jarRig.rotation.x += (target.y * 0.16 - jarRig.rotation.x) * ease;
    jar.position.y = Math.sin(elapsed * 0.9) * 0.05;
    shadow.scale.setScalar(1 - jar.position.y * 0.6);

    // Spices drift; a quick pointer movement stirs them faster for a moment.
    stir *= Math.exp(-dt * 1.6);
    swirl += dt * (0.16 + stir * 0.55);
    spices.update(elapsed, swirl);
    spices.group.rotation.y += (target.x * 0.18 - spices.group.rotation.y) * ease;

    renderer.render(scene, camera);
    if (firstFrame) {
      firstFrame = false;
      onFirstFrame();
    }
  };

  // Only animate while the hero is on screen and the tab is visible.
  let onScreen = true;
  const sync = (): void => {
    renderer.setAnimationLoop(onScreen && !document.hidden ? frame : null);
  };
  const intersection = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    sync();
  });
  intersection.observe(canvas);
  document.addEventListener('visibilitychange', sync);
  sync();

  return {
    dispose: () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', sync);
      intersection.disconnect();
      resizeObserver.disconnect();
      environment.dispose();
      renderer.dispose();
    },
  };
};
