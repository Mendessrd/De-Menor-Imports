import { getFirebaseServices, isFirebaseConfigured } from "./firebase.js";
import { formatPrice, isStoreProduct, resolveStoreImage, STORE_CATEGORY_SLUGS, updateCartCount } from "./store.js";

const productsElement = document.querySelector("#catalog-products");
const resultCount = document.querySelector("#result-count");
const loadMoreButton = document.querySelector("#load-more");
const filters = {
  category: document.querySelector("#category"),
  size: document.querySelector("#size"),
  color: document.querySelector("#color"),
};
const pageSize = 24;
let products = [];
let lastDocument = null;
let hasMore = true;
let loading = false;

const menuButton = document.querySelector(".menu-toggle");
menuButton?.addEventListener("click", () => {
  const isOpen = menuButton.getAttribute("aria-expanded") !== "true";
  menuButton.setAttribute("aria-expanded", String(isOpen));
  document.querySelector("#primary-nav")?.classList.toggle("is-open", isOpen);
});
updateCartCount();

if (!isFirebaseConfigured()) {
  productsElement.innerHTML = '<p class="catalog-message">Nosso catálogo está sendo preparado. Volte em breve para conhecer os produtos.</p>';
} else {
  loadNextPage().catch(showLoadError);
}

for (const control of Object.values(filters)) {
  control?.addEventListener("change", renderProducts);
}
loadMoreButton?.addEventListener("click", () => loadNextPage().catch(showLoadError));

async function loadNextPage() {
  if (loading || !hasMore) return;
  loading = true;
  if (loadMoreButton) loadMoreButton.disabled = true;
  try {
    const { db, firestore } = await getFirebaseServices();
    const constraints = [
      firestore.where("ativo", "==", true),
      firestore.where("categoriaSlug", "in", STORE_CATEGORY_SLUGS),
      firestore.orderBy("criadoEm", "desc"),
    ];
    if (lastDocument) constraints.push(firestore.startAfter(lastDocument));
    constraints.push(firestore.limit(pageSize));
    const snapshot = await firestore.getDocs(
      firestore.query(firestore.collection(db, "produtos"), ...constraints),
    );
    const nextProducts = snapshot.docs.map((document) => ({
      id: document.id,
      ...document.data(),
    })).filter(isStoreProduct);
    products.push(...nextProducts);
    lastDocument = snapshot.docs.at(-1) || lastDocument;
    hasMore = snapshot.docs.length === pageSize;
    updateCategoryOptions();
    updateOptionFilters();
    renderProducts();
  } finally {
    loading = false;
    if (loadMoreButton) {
      loadMoreButton.disabled = false;
      loadMoreButton.hidden = !hasMore;
    }
  }
}

function updateOptionFilters() {
  setOptions(filters.size, products.flatMap((product) => product.tamanhos || []), "Todos os tamanhos");
  setOptions(filters.color, products.flatMap((product) => (product.cores || []).map(colorName)), "Todas as cores");
}

function setOptions(select, values, placeholder) {
  if (!select) return;
  const selected = select.value;
  const options = [...new Set(values.map((value) => typeof value === "string" ? value : value?.nome).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
  select.innerHTML = `<option value="">${placeholder}</option>` +
    options.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`).join("");
  if (options.includes(selected)) select.value = selected;
}

function updateCategoryOptions() {
  const select = filters.category;
  if (!select) return;
  const selected = new URLSearchParams(location.search).get("categoria") || select.value;
  const categories = [...new Map(products.map((product) => {
    const name = product.categoriaNome || product.categoria || "";
    const slug = product.categoriaSlug || String(name).toLocaleLowerCase("pt-BR")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-");
    return [slug, { slug, name }];
  }).filter(([, category]) => category.name)).values()];
  select.innerHTML = '<option value="">Todas as categorias</option>' +
    categories.map(({ slug, name }) => `<option value="${escapeHtml(slug)}">${escapeHtml(name)}</option>`).join("");
  const matchingCategory = categories.find(({ slug, name }) =>
    slug === selected || name.toLocaleLowerCase("pt-BR") === selected.toLocaleLowerCase("pt-BR"));
  if (matchingCategory) select.value = matchingCategory.slug;
}

function renderProducts() {
  if (!productsElement) return;
  const category = filters.category?.value || "";
  const size = filters.size?.value || "";
  const color = filters.color?.value || "";
  let visible = products.filter((product) => {
    const productCategory = product.categoriaSlug || String(product.categoriaNome || product.categoria || "")
      .toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-");
    const sizes = (product.tamanhos || []).map((item) => typeof item === "string" ? item : item?.nome);
    const colors = (product.cores || []).map(colorName);
    return (!category || category === productCategory) &&
      (!size || sizes.includes(size)) &&
      (!color || colors.includes(color));
  });

  if (resultCount) resultCount.textContent = `${visible.length} ${visible.length === 1 ? "produto encontrado" : "produtos encontrados"}${hasMore ? " nesta página" : ""}`;
  if (!visible.length && !products.length) {
    productsElement.innerHTML = '<p class="catalog-message">Nenhum produto publicado ainda.</p>';
    return;
  }
  if (!visible.length) {
    productsElement.innerHTML = '<p class="catalog-message">Nenhum produto corresponde aos filtros. Ajuste sua busca.</p>';
    return;
  }
  productsElement.innerHTML = visible.map(productCard).filter(Boolean).join("");
}

function productCard(product) {
  const price = currentPrice(product);
  const image = resolveStoreImage(product.imagens?.[0]);
  if (!product.nome || !image || !Number.isFinite(price)) return "";
  const discounted = Number(product.precoPromocional) > 0 && Number(product.precoPromocional) < Number(product.preco);
  return `<article class="product-card">
    <a href="./produto.html?id=${encodeURIComponent(product.id)}">
      <div class="product-image-wrap">${discounted ? '<span class="product-badge">OFERTA</span>' : ""}
        <img src="${escapeHtml(image)}" alt="${escapeHtml(product.nome)}" loading="lazy">
      </div>
      <div class="product-info"><span class="product-name">${escapeHtml(product.nome)}</span>
        <p class="product-category">${escapeHtml(product.categoriaNome || "De Menor Imports")}</p>
        <div class="product-price">${formatPrice(price)}${discounted ? `<del>${formatPrice(Number(product.preco))}</del>` : ""}</div>
      </div>
    </a>
  </article>`;
}

function currentPrice(product) {
  const promo = Number(product.precoPromocional);
  return promo > 0 && promo < Number(product.preco) ? promo : Number(product.preco);
}

function colorName(color) {
  return typeof color === "string" ? color : color?.nome || "";
}

function showLoadError(error) {
  console.error("Não foi possível carregar o catálogo.", error);
  productsElement.innerHTML = '<p class="catalog-message">Não foi possível carregar os produtos agora. Tente novamente mais tarde.</p>';
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}
