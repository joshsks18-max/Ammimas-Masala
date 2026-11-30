import './style.css';
import { formatPrice, initCartButton, initSite, jarPlaceholder, products } from './site';

const catalog = document.querySelector<HTMLDivElement>('#catalog');

if (catalog) {
  catalog.innerHTML = products.map((product, index) => `
    <article class="catalog-item" id="${product.slug}" aria-labelledby="${product.slug}-name" style="--product-color: ${product.color}; --card-delay: ${index * 60}ms">
      ${jarPlaceholder(product)}
      <div class="catalog-copy">
        <p class="product-type">${product.type}</p>
        <h2 id="${product.slug}-name">${product.name}</h2>
        <p class="catalog-note">${product.note}</p>
        <p class="catalog-description">${product.description}</p>
        <dl class="catalog-facts">
          <div><dt>Net weight</dt><dd>${product.weight}</dd></div>
          <div><dt>Price</dt><dd>${formatPrice(product.price)}</dd></div>
        </dl>
        <button class="button button-primary" type="button" data-product="${product.name}" aria-label="Add ${product.name} to bag">Add to bag <span aria-hidden="true">+</span></button>
      </div>
    </article>`).join('');
  initSite(catalog);
  // Re-apply the hash jump now that the target exists.
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
}

initCartButton();
