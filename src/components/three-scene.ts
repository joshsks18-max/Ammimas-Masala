/**
 * Procedural 3D preview: brass bowl of chilli powder with whole dried chillies on a wooden board.
 * Every mesh and texture is generated here in code (no external model files), so the asset is fully owned.
 * It is a clearly labelled stand-in until a photogrammetry scan of the real product (GLB) is supplied.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type SceneController = { rotate(dTheta: number, dPhi: number): void; zoom(d: number): void; reset(): void; dispose(): void };

function rng(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

function woodTexture() {
  const r = rng(7);
  return canvasTexture(512, 256, (g) => {
    g.fillStyle = "#7a4a28"; g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 140; i++) {
      const y = r() * 256, amp = 1 + r() * 3, hue = 18 + r() * 12, l = 22 + r() * 22;
      g.strokeStyle = `hsla(${hue},45%,${l}%,${0.12 + r() * 0.25})`; g.lineWidth = 0.6 + r() * 2.2;
      g.beginPath();
      for (let x = 0; x <= 512; x += 16) g.lineTo(x, y + Math.sin(x / (30 + r() * 20) + i) * amp);
      g.stroke();
    }
    for (let i = 0; i < 6; i++) { // knots
      const x = r() * 512, y = r() * 256;
      const grd = g.createRadialGradient(x, y, 1, x, y, 18 + r() * 14);
      grd.addColorStop(0, "rgba(40,20,8,.7)"); grd.addColorStop(1, "rgba(40,20,8,0)");
      g.fillStyle = grd; g.beginPath(); g.ellipse(x, y, 34, 12, 0, 0, Math.PI * 2); g.fill();
    }
  });
}

function powderTexture() {
  const r = rng(3);
  return canvasTexture(512, 512, (g) => {
    g.fillStyle = "#a3260f"; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      const v = r();
      g.fillStyle = v < 0.5 ? `rgba(120,18,6,${0.4 + r() * 0.4})` : v < 0.85 ? `rgba(196,58,24,${0.35 + r() * 0.4})` : `rgba(235,120,60,${0.3 + r() * 0.3})`;
      g.fillRect(r() * 512, r() * 512, 1 + r() * 1.6, 1 + r() * 1.6);
    }
  });
}

function hammeredRoughness() {
  const r = rng(11);
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = "#6f6f6f"; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 420; i++) {
      const x = r() * 256, y = r() * 256, rad = 4 + r() * 9;
      const grd = g.createRadialGradient(x, y, 0, x, y, rad);
      grd.addColorStop(0, `rgba(30,30,30,${0.35 + r() * 0.3})`); grd.addColorStop(1, "rgba(30,30,30,0)");
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
  }, false);
}

export function mountScene(canvas: HTMLCanvasElement, opts: { autoRotate: boolean }): SceneController {
  const dpr = Math.min(window.devicePixelRatio, 1.5);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: dpr < 1.5, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  const target = new THREE.Vector3(0, 0.55, 0);
  const DEFAULT = { theta: 0.6, phi: 1.0, radius: 8.6 };
  const view = { ...DEFAULT };

  // Directional "window" key light with soft contact shadows.
  const key = new THREE.DirectionalLight(0xffe2b8, 3.2);
  key.position.set(-5, 7, 3); key.castShadow = true;
  key.shadow.mapSize.set(512, 512); key.shadow.radius = 4; key.shadow.bias = -0.0005;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
  scene.add(key);
  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x3b2312, 0.55));

  const disposables: { dispose(): void }[] = [envTex, pmrem];
  const track = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };

  // Wooden board
  const wood = track(woodTexture()); wood.repeat.set(1, 1);
  const board = new THREE.Mesh(track(new THREE.BoxGeometry(7, 0.3, 4.6)), track(new THREE.MeshStandardMaterial({ map: wood, roughness: 0.78 })));
  board.position.y = -0.15; board.receiveShadow = true; scene.add(board);

  // Brass bowl (lathe profile: rim → outer wall → foot → inner wall)
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(new THREE.Vector2(0.55 + Math.sin(t * Math.PI / 2) * 1.1, 0.06 + (1 - Math.cos(t * Math.PI / 2)) * 1.05)); }
  pts.push(new THREE.Vector2(1.66, 1.14));
  for (let i = 24; i >= 0; i--) { const t = i / 24; pts.push(new THREE.Vector2(0.12 + Math.sin(t * Math.PI / 2) * 1.47, 0.13 + (1 - Math.cos(t * Math.PI / 2)) * 1.0)); }
  pts.unshift(new THREE.Vector2(0, 0.0), new THREE.Vector2(0.55, 0.0), new THREE.Vector2(0.55, 0.06));
  const rough = track(hammeredRoughness()); rough.repeat.set(4, 2);
  const brass = track(new THREE.MeshStandardMaterial({ color: 0xc7973a, metalness: 1, roughness: 0.32, roughnessMap: rough, envMapIntensity: 1.1 }));
  const bowl = new THREE.Mesh(track(new THREE.LatheGeometry(pts, 64)), brass);
  bowl.castShadow = true; bowl.receiveShadow = true; scene.add(bowl);

  // Chilli powder mound with noisy displacement
  const r = rng(5);
  const mound = track(new THREE.SphereGeometry(1.42, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2));
  const pos = mound.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const d = Math.min(1, Math.hypot(x, z) / 1.42);
    // Conical heap with a soft peak, like spice poured into a bowl
    const n = Math.sin(x * 9.1) * Math.cos(z * 7.3) * 0.02 + (r() - 0.5) * 0.02;
    pos.setY(i, 0.78 * Math.pow(1 - d, 1.35) + (d < 0.98 ? n : 0));
  }
  mound.computeVertexNormals();
  const ptex = track(powderTexture()); ptex.repeat.set(3, 3);
  const powder = new THREE.Mesh(mound, track(new THREE.MeshStandardMaterial({ map: ptex, roughness: 1, color: 0xa8584a })));
  powder.position.y = 0.62; powder.castShadow = true; powder.receiveShadow = true; scene.add(powder);

  // Whole dried red chillies on the board
  const chilliMat = track(new THREE.MeshPhysicalMaterial({ color: 0x6a1206, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.5 }));
  const stemMat = track(new THREE.MeshStandardMaterial({ color: 0x4d5a22, roughness: 0.8 }));
  const chilliGeo = track(new THREE.CapsuleGeometry(0.11, 1.05, 8, 16));
  const stemGeo = track(new THREE.CylinderGeometry(0.035, 0.05, 0.28, 8));
  [[2.25, 1.1, 0.4], [2.6, 0.5, -0.5], [-2.3, -1.2, 2.1]].forEach(([x, z, rot]) => {
    const g = new THREE.Group();
    const c = new THREE.Mesh(chilliGeo, chilliMat); c.rotation.z = Math.PI / 2; c.scale.set(1, 1, 0.85); c.castShadow = true;
    const s = new THREE.Mesh(stemGeo, stemMat); s.rotation.z = Math.PI / 2; s.position.x = 0.75; s.castShadow = true;
    g.add(c, s); g.position.set(x, 0.1, z); g.rotation.y = rot; scene.add(g);
  });

  // Camera control (spherical coordinates), render on demand
  let needsRender = true, raf = 0, auto = opts.autoRotate, lastInteraction = 0, lastAuto = 0;
  const clampView = () => { view.phi = Math.min(1.45, Math.max(0.35, view.phi)); view.radius = Math.min(12, Math.max(4, view.radius)); };
  const place = () => {
    clampView();
    camera.position.set(
      target.x + view.radius * Math.sin(view.phi) * Math.sin(view.theta),
      target.y + view.radius * Math.cos(view.phi),
      target.z + view.radius * Math.sin(view.phi) * Math.cos(view.theta));
    camera.lookAt(target);
  };
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); needsRender = true;
  };
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  const loop = (t: number) => {
    raf = requestAnimationFrame(loop);
    if (document.hidden) return;
    if (auto && t - lastInteraction > 4000 && t - lastAuto > 33) { view.theta += 0.007; needsRender = true; lastAuto = t; }
    if (needsRender) { place(); renderer.render(scene, camera); needsRender = false; }
  };
  raf = requestAnimationFrame(loop);
  const touched = () => { lastInteraction = performance.now(); needsRender = true; };

  // Pointer: drag to rotate, pinch to zoom; wheel zoom
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchDist = 0;
  const onDown = (e: PointerEvent) => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); touched(); };
  const onMove = (e: PointerEvent) => {
    const prev = pointers.get(e.pointerId); if (!prev) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) { view.theta -= (e.clientX - prev.x) * 0.008; view.phi -= (e.clientY - prev.y) * 0.006; }
    else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist) view.radius *= pinchDist / d;
      pinchDist = d;
    }
    touched();
  };
  const onUp = (e: PointerEvent) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinchDist = 0; };
  const onWheel = (e: WheelEvent) => { e.preventDefault(); view.radius *= 1 + Math.sign(e.deltaY) * 0.08; touched(); };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  return {
    rotate(dt, dp) { view.theta += dt; view.phi += dp; touched(); },
    zoom(d) { view.radius += d; touched(); },
    reset() { Object.assign(view, DEFAULT); touched(); },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect();
      canvas.removeEventListener("pointerdown", onDown); canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp); canvas.removeEventListener("pointercancel", onUp); canvas.removeEventListener("wheel", onWheel);
      disposables.forEach((d) => d.dispose()); renderer.dispose();
      auto = false;
    },
  };
}
