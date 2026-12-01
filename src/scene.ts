import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * The hero scene: the masala jar (public/models/jar.glb) under warm, slowly moving
 * studio light, with whole spices and golden dust drifting around it.
 *
 * - Intro: the camera glides in while the lights come up.
 * - Pointer (desktop): layered parallax. The camera, jar, spices and dust each move by a
 *   different amount, and a quick movement "stirs" the spices.
 * - Touch (mobile): no pointer tracking (it would fight scrolling); a slow automatic drift instead.
 * - Scroll: as the hero scrolls away the jar turns and rises, the camera pulls back
 *   and the spices spread out.
 * - Performance: rendering pauses off screen and in background tabs, shaders compile before
 *   the first frame, and the pixel ratio steps down if frames run slow.
 *
 * The jar model is generated from tools/jar-model.ts (see tools/export-jar.html).
 */

export type SceneHandle = { dispose: () => void };
export type SceneOptions = {
  /** Touch-first device: lighter particle load, lower resolution cap, no pointer tracking. */
  touch: boolean;
  /** Called after the first frame is drawn, so the page can swap the poster for the canvas. */
  onFirstFrame: () => void;
};

const MODEL_URL = '/models/jar.glb';

/* ---------- small helpers ---------- */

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

const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
const damp = (current: number, target: number, ease: number): number => current + (target - current) * ease;

/* ---------- the jar model ---------- */

const loadJar = async (renderer: THREE.WebGLRenderer): Promise<THREE.Group> => {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(MODEL_URL);
  const anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  // Re-apply the rendering hints the model stores as glTF extras (see tools/jar-model.ts).
  gltf.scene.traverse((object) => {
    if (typeof object.userData.renderOrder === 'number') object.renderOrder = object.userData.renderOrder;
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material as THREE.MeshStandardMaterial;
    if (typeof material.userData.envMapIntensity === 'number') material.envMapIntensity = material.userData.envMapIntensity;
    if (material.map) material.map.anisotropy = anisotropy;
  });
  return gltf.scene;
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

type Spices = {
  /** Whole spices: orbit closest to the jar. */
  spices: THREE.Group;
  /** Fine golden dust: a separate layer so it can parallax at a different depth. */
  dust: THREE.Points;
  /** Large, faint out-of-focus motes far behind the jar. */
  bokeh: THREE.Points;
  update: (elapsed: number, swirl: number, spread: number) => void;
};

const buildSpices = (density: number): Spices => {
  const count = (n: number): number => Math.max(3, Math.round(n * density));
  const spices = new THREE.Group();
  const kinds: { geometry: THREE.BufferGeometry; material: THREE.Material; count: number; scale: number; stretch?: THREE.Vector3; minR: number; maxR: number }[] = [
    // Black peppercorns.
    { geometry: new THREE.IcosahedronGeometry(1, 1), material: new THREE.MeshStandardMaterial({ color: 0x2a1810, roughness: 0.85 }), count: count(34), scale: 0.05, minR: 1.35, maxR: 2.7 },
    // Dried chilli flakes.
    { geometry: new THREE.TetrahedronGeometry(1, 0), material: new THREE.MeshStandardMaterial({ color: 0x9e1f16, roughness: 0.6 }), count: count(34), scale: 0.05, stretch: new THREE.Vector3(1.4, 0.35, 1), minR: 1.3, maxR: 2.9 },
    // Green cardamom pods.
    { geometry: new THREE.SphereGeometry(1, 10, 8), material: new THREE.MeshStandardMaterial({ color: 0x7d8a3f, roughness: 0.7 }), count: count(12), scale: 0.065, stretch: new THREE.Vector3(0.65, 1.5, 0.65), minR: 1.5, maxR: 2.6 },
    // Star anise.
    { geometry: makeStarAnise(), material: new THREE.MeshStandardMaterial({ color: 0x6a3018, roughness: 0.8 }), count: count(6), scale: 0.13, minR: 1.6, maxR: 2.5 },
    // Cumin / fennel seeds.
    { geometry: new THREE.SphereGeometry(1, 8, 6), material: new THREE.MeshStandardMaterial({ color: 0xa47a3e, roughness: 0.8 }), count: count(30), scale: 0.035, stretch: new THREE.Vector3(0.45, 1.6, 0.45), minR: 1.3, maxR: 2.8 },
  ];

  const dummy = new THREE.Object3D();
  const layers = kinds.map((kind) => {
    const mesh = new THREE.InstancedMesh(kind.geometry, kind.material, kind.count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; // instances move every frame; their bounds would go stale
    spices.add(mesh);
    const orbits = Array.from({ length: kind.count }, () => randomOrbit(kind.minR, kind.maxR, kind.scale));
    return { mesh, orbits, stretch: kind.stretch ?? new THREE.Vector3(1, 1, 1) };
  });

  // Fine turmeric / chilli dust as points.
  const dustCount = count(260);
  const dustPositions = new Float32Array(dustCount * 3);
  const dustOrbits = Array.from({ length: dustCount }, () => randomOrbit(1.1, 3.2, 1));
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3).setUsage(THREE.DynamicDrawUsage));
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

  // Bokeh: a few big, soft, static motes behind everything. Static, so no per-frame upload.
  const bokehCount = count(26);
  const bokehPositions = new Float32Array(bokehCount * 3);
  for (let i = 0; i < bokehCount; i += 1) {
    bokehPositions[i * 3] = (Math.random() - 0.5) * 9;
    bokehPositions[i * 3 + 1] = -1.6 + Math.random() * 4.2;
    bokehPositions[i * 3 + 2] = -3 - Math.random() * 3;
  }
  const bokehGeometry = new THREE.BufferGeometry();
  bokehGeometry.setAttribute('position', new THREE.BufferAttribute(bokehPositions, 3));
  const bokeh = new THREE.Points(
    bokehGeometry,
    new THREE.PointsMaterial({
      size: 0.55,
      map: makeRadialTexture('rgba(255,214,150,0.55)', 'rgba(255,214,150,0)', 64),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.32,
    }),
  );

  const p = new THREE.Vector3();
  // Spices that drift directly in front of the label shrink out of the way so it stays readable.
  const labelClearance = (pos: THREE.Vector3): number => {
    if (pos.z < 0.4 || pos.y < -0.85 || pos.y > 0.6) return 1;
    return THREE.MathUtils.smoothstep(Math.abs(pos.x), 0.75, 1.25);
  };
  const place = (orbit: Orbit, elapsed: number, swirl: number, spread: number, out: THREE.Vector3): void => {
    const angle = orbit.angle + swirl * orbit.speed;
    const radius = orbit.radius * spread;
    out.set(
      Math.cos(angle) * radius,
      orbit.height * (0.85 + spread * 0.15) + Math.sin(elapsed * 0.8 + orbit.bob) * 0.12,
      Math.sin(angle) * radius * 0.75,
    );
  };

  const update = (elapsed: number, swirl: number, spread: number): void => {
    layers.forEach(({ mesh, orbits, stretch }) => {
      orbits.forEach((orbit, index) => {
        place(orbit, elapsed, swirl, spread, dummy.position);
        dummy.rotation.set(orbit.spin.x * elapsed, orbit.spin.y * elapsed, orbit.spin.z * elapsed);
        dummy.scale.copy(stretch).multiplyScalar(orbit.scale * labelClearance(dummy.position));
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
    dustOrbits.forEach((orbit, index) => {
      place(orbit, elapsed, swirl * 0.8, spread * 1.08, p);
      dustPositions[index * 3] = p.x;
      dustPositions[index * 3 + 1] = p.y;
      dustPositions[index * 3 + 2] = p.z;
    });
    dustGeometry.attributes.position.needsUpdate = true;
    bokeh.position.y = Math.sin(elapsed * 0.15) * 0.15;
  };

  return { spices, dust, bokeh, update };
};

/* ---------- scene ---------- */

export const createScene = async (canvas: HTMLCanvasElement, options: SceneOptions): Promise<SceneHandle> => {
  const { touch, onFirstFrame } = options;
  const maxPixelRatio = touch ? 1.5 : 1.75;
  let pixelRatio = Math.min(window.devicePixelRatio, maxPixelRatio);

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.55; // brought up during the intro

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environment;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  const lookTarget = new THREE.Vector3(0, 0.15, 0);

  /* Cinematic lighting: warm key that slowly sweeps across the glass, a hot orange rim from
     behind, a faint cool fill for contrast, and a soft glow behind the jar. */
  scene.add(new THREE.HemisphereLight(0xfff0d6, 0x6b2a1c, 1.1));
  const key = new THREE.DirectionalLight(0xffe2b0, 2.8);
  key.position.set(-3.5, 5, 6);
  const rim = new THREE.DirectionalLight(0xff9a4a, 2.6);
  rim.position.set(4, 2, -4);
  const fill = new THREE.DirectionalLight(0xa9c2ff, 0.45);
  fill.position.set(-5, 0.5, -2);
  scene.add(key, rim, fill);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeRadialTexture('rgba(255,196,110,0.75)', 'rgba(255,196,110,0)', 128),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
    }),
  );
  glow.position.set(0.15, 0.35, -1.6);
  glow.scale.setScalar(5.2);
  scene.add(glow);

  // Soft contact shadow under the jar (a textured plane: far cheaper than a shadow map).
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.4),
    new THREE.MeshBasicMaterial({ map: makeRadialTexture('rgba(61,26,22,0.45)', 'rgba(61,26,22,0)'), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.06;
  scene.add(shadow);

  const jar = await loadJar(renderer);
  const jarRig = new THREE.Group();
  jarRig.add(jar);
  scene.add(jarRig);

  const { spices, dust, bokeh, update: updateSpices } = buildSpices(touch ? 0.55 : 1);
  scene.add(spices, dust, bokeh);

  /* ---------- input ---------- */

  // Pointer, normalised to -1..1 across the whole window.
  const pointer = new THREE.Vector2();
  let lastX = 0;
  let lastY = 0;
  let stir = 0;
  const onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return; // touch drags are scrolls
    const nx = (event.clientX / window.innerWidth) * 2 - 1;
    const ny = (event.clientY / window.innerHeight) * 2 - 1;
    stir = Math.min(stir + Math.hypot(nx - lastX, ny - lastY) * 2.2, 3);
    lastX = nx;
    lastY = ny;
    pointer.set(nx, ny);
  };
  if (!touch) window.addEventListener('pointermove', onPointerMove, { passive: true });

  // Scroll: 0 while the top of the 3D area is still on screen, rising to 1 as it scrolls away.
  // Measured from the canvas, not the hero section: on phones the jar sits below the hero text,
  // so the section has already scrolled a long way by the time the jar comes into view.
  let scrollTarget = 0;
  const readScroll = (): void => {
    const rect = canvas.getBoundingClientRect();
    scrollTarget = THREE.MathUtils.clamp(-rect.top / Math.max(rect.height * 0.9, 1), 0, 1);
  };
  window.addEventListener('scroll', readScroll, { passive: true });
  readScroll();

  /* ---------- sizing ---------- */

  let baseDistance = 7.4;
  const resize = (): void => {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Pull the camera back on narrow canvases so the jar and spices always fit.
    baseDistance = camera.aspect < 0.9 ? (7.4 / Math.max(camera.aspect, 0.55)) * 0.9 : 7.4;
    camera.updateProjectionMatrix();
    readScroll();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  /* ---------- animation ---------- */

  const INTRO_SECONDS = 2.4;
  const timer = new THREE.Timer();
  let intro = 0;
  let swirl = 0;
  let scroll = scrollTarget;
  let firstFrame = true;
  // Smoothed state (all damped towards their targets every frame; nothing allocated per frame).
  let camX = 0;
  let camY = 0;
  let jarTurn = 0;
  let jarTilt = 0;
  let spiceTurn = 0;
  // Adaptive quality: average frame time over ~1.5 s; step the pixel ratio down if it is slow.
  let sampleTime = 0;
  let sampleFrames = 0;

  const placeCamera = (): void => {
    const t = easeOutCubic(Math.min(intro / INTRO_SECONDS, 1));
    const orbit = (1 - t) * -0.38 + camX * 0.07; // swings in from the left, then follows the pointer a little
    const distance = baseDistance + (1 - t) * 2.6 + scroll * 1.7;
    camera.position.set(
      Math.sin(orbit) * distance + camX * 0.35,
      0.45 + (1 - t) * 0.9 + scroll * 0.8 - camY * 0.22,
      Math.cos(orbit) * distance,
    );
    lookTarget.y = 0.15 + scroll * 0.45;
    camera.lookAt(lookTarget);
  };

  const frame = (): void => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    const elapsed = timer.getElapsed();
    const ease = 1 - Math.exp(-dt * 3.2);
    intro = Math.min(intro + dt, INTRO_SECONDS);
    const lightsUp = easeOutCubic(intro / INTRO_SECONDS);

    // On touch screens, a slow figure-of-eight drift stands in for the pointer.
    const targetX = touch ? Math.sin(elapsed * 0.32) * 0.45 : pointer.x;
    const targetY = touch ? Math.sin(elapsed * 0.21) * 0.25 : pointer.y;
    camX = damp(camX, targetX, ease);
    camY = damp(camY, targetY, ease);
    scroll = damp(scroll, scrollTarget, 1 - Math.exp(-dt * 6));
    placeCamera();

    // Jar: turns towards the pointer with an idle sway; scrolling turns it round and lifts it.
    const idle = Math.sin(elapsed * 0.4) * 0.12;
    jarTurn = damp(jarTurn, camX * 0.55 + idle + scroll * Math.PI * 0.9, ease);
    jarTilt = damp(jarTilt, camY * 0.16 - scroll * 0.12, ease);
    jarRig.rotation.set(jarTilt, jarTurn, 0);
    jar.position.y = Math.sin(elapsed * 0.9) * 0.05 + scroll * 0.35;
    shadow.scale.setScalar(1 - jar.position.y * 0.6);
    (shadow.material as THREE.MeshBasicMaterial).opacity = 1 - scroll * 0.7;

    // Spices drift; a quick pointer movement stirs them, scrolling spreads them out.
    stir *= Math.exp(-dt * 1.6);
    swirl += dt * (0.16 + stir * 0.55 + scroll * 0.4);
    updateSpices(elapsed, swirl, 1 + scroll * 0.55);
    // Depth parallax: each layer follows the pointer by a different amount.
    spiceTurn = damp(spiceTurn, camX * 0.18, ease);
    spices.rotation.y = spiceTurn;
    dust.position.set(-camX * 0.22, camY * 0.12, 0);
    bokeh.position.x = -camX * 0.6;

    // Lights: exposure and glow come up in the intro; the key light sweeps slowly across the glass.
    renderer.toneMappingExposure = 0.55 + lightsUp * 0.45 - scroll * 0.18;
    key.position.x = -3.5 + Math.sin(elapsed * 0.25) * 1.6;
    rim.intensity = 2.6 + Math.sin(elapsed * 0.6) * 0.25;
    (glow.material as THREE.SpriteMaterial).opacity = lightsUp * (0.55 + Math.sin(elapsed * 0.5) * 0.06);

    renderer.render(scene, camera);

    if (firstFrame) {
      firstFrame = false;
      onFirstFrame();
    }

    if (intro >= INTRO_SECONDS && pixelRatio > 1) {
      sampleTime += dt;
      sampleFrames += 1;
      if (sampleFrames === 90) {
        if (sampleTime / sampleFrames > 1 / 45) {
          pixelRatio = Math.max(1, pixelRatio - 0.25);
          renderer.setPixelRatio(pixelRatio);
          resize();
        }
        sampleTime = 0;
        sampleFrames = 0;
      }
    }
  };

  // Build every shader before the first frame so the intro does not stutter.
  placeCamera();
  updateSpices(0, 0, 1);
  // compileAsync needs KHR_parallel_shader_compile (missing in Firefox, for one); without it
  // three.js warns and compiles synchronously anyway, so call the plain version there.
  if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, camera);
  else renderer.compile(scene, camera);

  // Only animate while the hero is on screen and the tab is visible.
  let onScreen = true;
  const sync = (): void => {
    const run = onScreen && !document.hidden;
    if (run) timer.reset?.(); // no jump in animation time after a pause
    renderer.setAnimationLoop(run ? frame : null);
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
      window.removeEventListener('scroll', readScroll);
      document.removeEventListener('visibilitychange', sync);
      intersection.disconnect();
      resizeObserver.disconnect();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        for (const material of [mesh.material ?? []].flat()) {
          for (const value of Object.values(material)) if ((value as THREE.Texture | null)?.isTexture) (value as THREE.Texture).dispose();
          material.dispose();
        }
      });
      environment.dispose();
      renderer.dispose();
    },
  };
};
