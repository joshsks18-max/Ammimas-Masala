// Shared data and behaviour used by every page.

export type Product = {
  slug: string;
  name: string;
  type: string;
  note: string;
  description: string;
  /** Placeholder pack size: replace with the real net weight/volume. */
  weight: string;
  /** Placeholder price in rupees: replace with the real price. */
  price: number;
  color: string;
};

export const products: Product[] = [
  {
    slug: 'sambar-masala',
    name: 'Sambar Masala',
    type: 'Stone-ground blend',
    note: 'Deep, tangy, comforting',
    description: 'Roasted coriander, chana dal and red chillies, ground slowly with a pinch of hing. Stir a spoonful into simmering dal and tamarind for a sambar that tastes like Sunday lunch.',
    weight: '200 g',
    price: 220,
    color: '#b64d2d',
  },
  {
    slug: 'garam-masala',
    name: 'Garam Masala',
    type: 'Warming whole spices',
    note: 'A warm finishing flourish',
    description: 'Cinnamon, clove, cardamom and pepper, dry-roasted until fragrant and ground fine. Add a pinch at the end of cooking to lift curries, biryanis and kurmas.',
    weight: '100 g',
    price: 240,
    color: '#734535',
  },
  {
    slug: 'golden-ghee',
    name: 'Golden Ghee',
    type: 'Slow-cultured & pure',
    note: 'Nutty, golden, generous',
    description: 'Cultured butter simmered gently until it turns golden and smells of toasted nuts. Spoon it over hot rice, use it for tempering, or finish a sweet with it.',
    weight: '500 ml',
    price: 560,
    color: '#d79a25',
  },
  {
    slug: 'ginger-garlic-paste',
    name: 'Ginger Garlic Paste',
    type: 'Freshly blended',
    note: 'The start of something good',
    description: 'Fresh ginger and garlic blended in the right balance, ready for the first sizzle in the pan. Saves the peeling and keeps the flavour.',
    weight: '200 g',
    price: 180,
    color: '#88944c',
  },
  {
    slug: 'chicken-masala',
    name: 'Chicken Masala',
    type: 'A family favourite',
    note: 'Bold enough for Sunday',
    description: 'A rich, peppery blend of fennel, coriander, chilli and whole spices, made for chicken curries and roasts. Equally good with mushrooms or potatoes.',
    weight: '200 g',
    price: 230,
    color: '#b87a25',
  },
  {
    slug: 'chilli-powder',
    name: 'Chilli Powder',
    type: 'Sun-dried chillies',
    note: 'A bright little spark',
    description: 'Whole red chillies dried in the sun and ground for colour and steady heat. Use it in curries, marinades, or a quick tadka.',
    weight: '200 g',
    price: 190,
    color: '#af2d25',
  },
];

export const formatPrice = (price: number): string => `₹${price}`;

/** Static jar illustration used until real product photos are ready. */
export const jarPlaceholder = (product: Product): string => `
  <div class="product-jar" role="img" aria-label="${product.name} jar (product photo coming soon)">
    <span class="jar-lid"></span><span class="jar-label" aria-hidden="true">Ammima's<br /><b>${product.name}</b></span><span class="jar-shine"></span>
  </div>`;

let cartCount = 0;

export const addToCart = (name: string): void => {
  cartCount += 1;
  const countElement = document.querySelector<HTMLSpanElement>('#cart-count');
  if (countElement) countElement.textContent = String(cartCount);
  const toast = document.querySelector<HTMLDivElement>('#toast');
  if (toast) {
    toast.textContent = `${name} added to your bag`;
    toast.classList.add('is-visible');
    window.setTimeout(() => toast.classList.remove('is-visible'), 2200);
  }
};

/** Wires up the bag button and any "Add" buttons carrying data-product. */
export const initSite = (root: ParentNode = document): void => {
  root.querySelectorAll<HTMLButtonElement>('[data-product]').forEach((button) =>
    button.addEventListener('click', () => addToCart(button.dataset.product ?? 'Item')),
  );
};

export const initCartButton = (): void => {
  document.querySelector('#cart-button')?.addEventListener('click', () => addToCart('A little something'));
};
