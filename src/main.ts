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
 * The 3D jar only loads where it will run smoothly: a desktop-sized screen with a mouse,
 * WebGL available, and no reduced-motion or data-saver preference. Everyone else keeps the
 * static poster image, and never downloads Three.js at all.
 * Add ?scene=3d or ?scene=static to the URL to force either version for testing.
 */
const shouldRun3D = (): boolean => {
  const forced = new URLSearchParams(window.location.search).get('scene');
  if (forced === 'static') return false;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  const hasWebGL = (() => {
    try {
      return Boolean(document.createElement('canvas').getContext('webgl2'));
    } catch {
      return false;
    }
  })();
  if (forced === '3d') return hasWebGL;
  return (
    hasWebGL &&
    !connection?.saveData &&
    window.matchMedia('(min-width: 801px) and (pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
};

const startScene = async (): Promise<void> => {
  const wrap = document.querySelector<HTMLDivElement>('.scene-wrap');
  const canvas = document.querySelector<HTMLCanvasElement>('#spice-scene');
  if (!wrap || !canvas || !shouldRun3D()) return;
  try {
    const { createScene } = await import('./scene');
    createScene(canvas, () => wrap.classList.add('is-live'));
  } catch (error) {
    console.warn('3D scene unavailable, keeping the static image.', error);
  }
};

renderProducts();
void startScene();
initCartButton();
