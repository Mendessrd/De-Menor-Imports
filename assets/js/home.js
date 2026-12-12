import { getFirebaseServices, isFirebaseConfigured } from "./firebase.js";
import { formatPrice, getEffectivePrice, isStoreProduct, resolveStoreImage, STORE_CATEGORY_SLUGS, updateCartCount } from "./store.js";

const menuButton = document.querySelector(".menu-toggle");
const navigation = document.querySelector("#primary-nav");
menuButton?.addEventListener("click", () => {
  const isOpen = menuButton.getAttribute("aria-expanded") !== "true";
  menuButton.setAttribute("aria-expanded", String(isOpen));
  navigation?.classList.toggle("is-open", isOpen);
});

updateCartCount();

const featuredProducts = document.querySelector("#featured-products");
if (featuredProducts) {
  if (!isFirebaseConfigured()) {
    featuredProducts.innerHTML = '<p class="catalog-message">Nosso catálogo está sendo preparado. Volte em breve para conhecer os produtos.</p>';
  } else {
    loadFeaturedProducts().catch((error) => {
      console.error("Não foi possível carregar os produtos em destaque.", error);
      featuredProducts.innerHTML = '<p class="catalog-message">Não foi possível carregar os produtos agora. Tente novamente mais tarde.</p>';
    });
  }
}

async function loadFeaturedProducts() {
  const { db, firestore } = await getFirebaseServices();
  const productsQuery = firestore.query(
    firestore.collection(db, "produtos"),
    firestore.where("ativo", "==", true),
    firestore.where("categoriaSlug", "in", STORE_CATEGORY_SLUGS),
    firestore.limit(4),
  );
  const snapshot = await firestore.getDocs(productsQuery);
  const storeProducts = snapshot.docs
    .map((productDoc) => ({ id: productDoc.id, ...productDoc.data() }))
    .filter(isStoreProduct);
  if (!storeProducts.length) {
    featuredProducts.innerHTML = '<p class="catalog-message">Em breve, novidades por aqui.</p>';
    return;
  }

  featuredProducts.innerHTML = storeProducts.map((product) => {
    const image = resolveStoreImage(product.imagens?.[0]);
    const price = getEffectivePrice(product);
    const discounted = Number(product.precoPromocional) > 0 &&
      Number(product.precoPromocional) < Number(product.preco);
    if (!product.nome || !image || !Number.isFinite(price)) return "";
    const oldPrice = discounted
      ? `<del>${formatPrice(product.preco)}</del>`
      : "";
    return `<article class="product-card">
      <a href="./produto.html?id=${encodeURIComponent(product.id)}" aria-label="${escapeHtml(product.nome)}">
        <div class="product-image-wrap"><img src="${escapeHtml(image)}" alt="${escapeHtml(product.nome)}" loading="lazy"></div>
        <div class="product-info">
          <span class="product-name">${escapeHtml(product.nome)}</span>
          <p class="product-category">${escapeHtml(product.categoriaNome || "De Menor Imports")}</p>
          <div class="product-price">${formatPrice(price)}${oldPrice}</div>
        </div>
      </a>
    </article>`;
  }).filter(Boolean).join("") || '<p class="catalog-message">Em breve, novidades por aqui.</p>';
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}
