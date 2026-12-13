// Loaded on demand only (dynamic import) — keeps three.js out of the menu/checkout bundles.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export async function mountJarScene(
  host: HTMLElement,
  opts: { url: string; reducedMotion: boolean; onProgress: (p: number) => void },
): Promise<() => void> {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.dataset["3dCanvas"] = "";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Interactive 3D preview model of a ghee jar on a wooden board");
  canvas.setAttribute("aria-describedby", "jar-3d-help");
  canvas.style.touchAction = "none";
  canvas.style.outlineOffset = "-4px";
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  const home = new THREE.Vector3(2.4, 1.9, 3.4);
  camera.position.copy(home);

  // Warm directional "window light" from the left with soft contact shadows, plus fill.
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x6b4a2a, 0.9));
  const sun = new THREE.DirectionalLight(0xffe2b0, 2.6);
  sun.position.set(-3, 4, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 6;
  sun.shadow.camera.left = sun.shadow.camera.bottom = -2;
  sun.shadow.camera.right = sun.shadow.camera.top = 2;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xffffff, 0.6);
  rim.position.set(3, 2, -3);
  scene.add(rim);

  const manager = new THREE.LoadingManager();
  const gltf = await new GLTFLoader(manager).loadAsync(opts.url, (e) => e.total && opts.onProgress(e.loaded / e.total));
  gltf.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      const m = o as THREE.Mesh;
      m.castShadow = m.name !== "board";
      m.receiveShadow = true;
      if (m.name === "jar_glass") m.renderOrder = 2;
    }
  });
  gltf.scene.position.y = -0.5;
  scene.add(gltf.scene);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 0.05, 0);
  controls.enableDamping = !opts.reducedMotion;
  controls.enablePan = false;
  controls.minDistance = 2.2;
  controls.maxDistance = 7;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.autoRotate = false; // never moves on its own; respects reduced motion by default
  controls.update();

  // Keyboard controls (WCAG 2.1.1): arrows rotate, +/- zoom, R resets.
  const spherical = new THREE.Spherical();
  const onKey = (e: KeyboardEvent) => {
    const step = 0.15;
    const offset = camera.position.clone().sub(controls.target);
    spherical.setFromVector3(offset);
    let handled = true;
    switch (e.key) {
      case "ArrowLeft": spherical.theta -= step; break;
      case "ArrowRight": spherical.theta += step; break;
      case "ArrowUp": spherical.phi = Math.max(0.2, spherical.phi - step); break;
      case "ArrowDown": spherical.phi = Math.min(controls.maxPolarAngle, spherical.phi + step); break;
      case "+": case "=": spherical.radius = Math.max(controls.minDistance, spherical.radius * 0.9); break;
      case "-": case "_": spherical.radius = Math.min(controls.maxDistance, spherical.radius * 1.1); break;
      case "r": case "R": camera.position.copy(home); controls.update(); render(); e.preventDefault(); return;
      default: handled = false;
    }
    if (!handled) return;
    e.preventDefault();
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(spherical));
    controls.update();
    render();
  };
  canvas.addEventListener("keydown", onKey);

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    render();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  // Render on demand only (no continuous loop) — saves battery; damping frames run while interacting.
  let raf = 0;
  function render() {
    renderer.render(scene, camera);
  }
  const tick = () => {
    if (controls.update()) {
      render();
      raf = requestAnimationFrame(tick);
    } else raf = 0;
  };
  controls.addEventListener("change", () => {
    render();
    if (controls.enableDamping && !raf) raf = requestAnimationFrame(tick);
  });
  resize();

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    canvas.removeEventListener("keydown", onKey);
    controls.dispose();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => {
          Object.values(mat).forEach((v) => v instanceof THREE.Texture && v.dispose());
          mat.dispose();
        });
      }
    });
    renderer.dispose();
    canvas.remove();
  };
}
