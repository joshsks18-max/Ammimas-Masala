import './style.css';

import { formatPrice, initCartButton, initSite, jarPlaceholder, products } from './site';

const productGrid = document.querySelector<HTMLDivElement>('#product-grid');

const renderProducts = (): void => {
  if (!productGrid) return;
  productGrid.innerHTML = products.map((product, index) => `
    <article class="product-card" style="--product-color: ${product.color}; --card-delay: ${index * 60}ms">
      ${jarPlaceholder(product)}
      <p class="product-type">${product.type}</p><h3><a href="/products.html#${product.slug}">${product.name}</a></h3><p class="product-note">${product.note}</p>
      <div class="product-buy"><span>${formatPrice(product.price)}</span><button type="button" data-product="${product.name}" aria-label="Add ${product.name} to bag">Add <span aria-hidden="true">+</span></button></div>
    </article>`).join('');
  initSite(productGrid);
};

/**
 * The 3D jar loads on desktop and mobile when it can run smoothly: WebGL 2 available, no
 * reduced-motion or data-saver preference, and not a low-end device (2 or fewer CPU cores or
 * 2 GB or less memory). Everyone else keeps the static poster image, and never downloads
 * Three.js or the model at all. Touch devices get a lighter version (see scene.ts).
 * Add ?scene=3d or ?scene=static to the URL to force either version for testing.
 */
const shouldRun3D = (): boolean => {
  const forced = new URLSearchParams(window.location.search).get('scene');
  if (forced === 'static') return false;
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  const hasWebGL = (() => {
    try {
      return Boolean(document.createElement('canvas').getContext('webgl2'));
    } catch {
      return false;
    }
  })();
  if (forced === '3d') return hasWebGL;
  const lowEnd = (nav.hardwareConcurrency ?? 4) <= 2 || (nav.deviceMemory ?? 4) <= 2;
  return (
    hasWebGL &&
    !lowEnd &&
    !nav.connection?.saveData &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
};

const startScene = async (): Promise<void> => {
  const wrap = document.querySelector<HTMLDivElement>('.scene-wrap');
  const canvas = document.querySelector<HTMLCanvasElement>('#spice-scene');
  if (!wrap || !canvas || !shouldRun3D()) return;
  try {
    const { createScene } = await import('./scene');
    await createScene(canvas, {
      touch: !window.matchMedia('(hover: hover) and (pointer: fine)').matches,
      onFirstFrame: () => wrap.classList.add('is-live'),
    });
  } catch (error) {
    console.warn('3D scene unavailable, keeping the static image.', error);
  }
};

// Start the 3D scene once the page has painted and the browser is idle, so Three.js and the
// model never compete with the poster image and product grid for the first load.
const whenIdle = (callback: () => void): void => {
  const run = (): void => {
    // Safari has no requestIdleCallback; fall back to a short delay.
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(callback, { timeout: 2000 });
    else setTimeout(callback, 300);
  };
  if (document.readyState === 'complete') run();
  else window.addEventListener('load', run, { once: true });
};

renderProducts();
whenIdle(() => void startScene());
initCartButton();
