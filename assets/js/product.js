import { getFirebaseServices, isFirebaseConfigured } from "./firebase.js";
import { formatPrice, isStoreProduct, readCart, resolveStoreImage, updateCartCount } from "./store.js";

const detail = document.querySelector("#product-detail");
const params = new URLSearchParams(location.search);
const productId = params.get("id");
const menuButton = document.querySelector(".menu-toggle");
menuButton?.addEventListener("click", () => {
  const isOpen = menuButton.getAttribute("aria-expanded") !== "true";
  menuButton.setAttribute("aria-expanded", String(isOpen));
  document.querySelector("#primary-nav")?.classList.toggle("is-open", isOpen);
});
updateCartCount();

if (!productId) {
  showMessage("Produto não informado. Volte ao catálogo para escolher um produto.");
} else if (!isFirebaseConfigured()) {
  showMessage("Os detalhes do produto estarão disponíveis quando o catálogo for configurado.");
} else {
  loadProduct().catch((error) => {
    console.error("Não foi possível carregar o produto.", error);
    showMessage("Não foi possível carregar este produto agora. Tente novamente mais tarde.");
  });
}

async function loadProduct() {
  const { db, firestore } = await getFirebaseServices();
  const snapshot = await firestore.getDoc(firestore.doc(db, "produtos", productId));
  if (!snapshot.exists() || !isStoreProduct(snapshot.data())) {
    showMessage("Este produto não está disponível.");
    return;
  }
  renderProduct({ id: snapshot.id, ...snapshot.data() });
}

function renderProduct(product) {
  const price = currentPrice(product);
  if (!product.nome || !Number.isFinite(price)) {
    showMessage("As informações deste produto estão incompletas.");
    return;
  }
  document.title = `${product.nome} — De Menor Imports`;
  const sizes = Array.isArray(product.tamanhos) ? product.tamanhos : [];
  const colors = Array.isArray(product.cores) ? product.cores : [];
  const stock = Array.isArray(product.variacoes) && product.variacoes.length
    ? product.variacoes.reduce((sum, variation) => sum + (Number(variation.estoque) || 0), 0)
    : Number(product.estoque);
  const stockText = Number.isFinite(stock) ? (stock > 0 ? "Disponível para compra" : "Sem estoque") : "Estoque sujeito à confirmação";
  const gallery = (product.imagens || []).map(resolveStoreImage).filter(Boolean);
  detail.innerHTML = `<nav class="breadcrumbs" aria-label="Trilha de navegação"><a href="./index.html">Início</a><span>/</span><a href="./produtos.html">Produtos</a><span>/</span><span>${escapeHtml(product.nome)}</span></nav>
    <div class="detail-layout">
      <div class="detail-gallery">${gallery.length ? gallery.map((image, index) =>
        `<img src="${escapeHtml(image)}" alt="${escapeHtml(product.nome)}${gallery.length > 1 ? ` — imagem ${index + 1}` : ""}"${index ? " loading=\"lazy\"" : ""}>`).join("") : '<div class="detail-no-image">Imagem indisponível</div>'}</div>
      <section class="detail-info" aria-labelledby="detail-title">
        <p class="eyebrow">${escapeHtml(product.categoriaNome || "DE MENOR IMPORTS")}</p>
        <h1 id="detail-title">${escapeHtml(product.nome)}</h1>
        <div class="detail-price">${formatPrice(price)}${price !== Number(product.preco) ? `<del>${formatPrice(Number(product.preco))}</del>` : ""}</div>
        <p class="detail-stock">${escapeHtml(stockText)}</p>
        <p class="detail-description">${escapeHtml(product.descricao || "Peça De Menor Imports.")}</p>
        ${sizes.length ? `<label class="option-label" for="size-select">TAMANHO</label><select class="detail-select" id="size-select" required><option value="">Selecione um tamanho</option>${sizes.map((size) => `<option value="${escapeHtml(typeof size === "string" ? size : size.nome)}">${escapeHtml(typeof size === "string" ? size : size.nome)}</option>`).join("")}</select>` : ""}
        ${colors.length ? `<label class="option-label" for="color-select">COR</label><select class="detail-select" id="color-select" required><option value="">Selecione uma cor</option>${colors.map((color) => { const name = typeof color === "string" ? color : color.nome; return `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`; }).join("")}</select>` : ""}
        <label class="option-label" for="quantity-select">QUANTIDADE</label><input class="detail-select quantity-input" id="quantity-select" type="number" min="1" max="20" value="1" inputmode="numeric">
        <button class="button button-dark add-to-cart" id="add-to-cart" type="button" ${Number.isFinite(stock) && stock < 1 ? "disabled" : ""}>ADICIONAR AO CARRINHO <span aria-hidden="true">↗</span></button>
        <p class="detail-note">O estoque e o preço final serão confirmados no checkout.</p>
      </section>
    </div>`;
  document.querySelector("#add-to-cart")?.addEventListener("click", () => addToCart(product, price));
}

function addToCart(product, price) {
  const size = document.querySelector("#size-select")?.value || "";
  const color = document.querySelector("#color-select")?.value || "";
  const quantity = Number(document.querySelector("#quantity-select")?.value);
  if ((product.tamanhos?.length && !size) || (product.cores?.length && !color)) {
    showToast("Selecione as opções obrigatórias do produto.");
    return;
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    showToast("Informe uma quantidade entre 1 e 20.");
    return;
  }
  const variant = product.variacoes?.find((item) =>
    (!product.tamanhos?.length || item.tamanho === size) &&
    (!product.cores?.length || item.cor === color));
  const cart = readCart();
  const lineId = `${product.id}::${size}::${color}`;
  const currentQuantity = cart.find((item) => item.lineId === lineId)?.quantidade || 0;
  if (quantity + currentQuantity > 20) {
    showToast("O limite por produto é de 20 unidades.");
    return;
  }
  if (variant && Number.isFinite(Number(variant.estoque)) && quantity + currentQuantity > Number(variant.estoque)) {
    showToast("A quantidade escolhida excede o estoque disponível.");
    return;
  }
  const existing = cart.find((item) => item.lineId === lineId);
  if (existing) existing.quantidade = Number(existing.quantidade) + quantity;
  else cart.push({
    lineId, produtoId: product.id, nome: product.nome,
    imagem: resolveStoreImage(product.imagens?.[0]), tamanho: size, cor: color,
    preco: price, quantidade: quantity,
  });
  try {
    localStorage.setItem("dmi-cart", JSON.stringify(cart));
  } catch (error) {
    console.error("Não foi possível salvar o carrinho.", error);
    showToast("Não foi possível salvar seu carrinho neste navegador.");
    return;
  }
  updateCartCount();
  showToast("Produto adicionado ao carrinho.");
}

function currentPrice(product) {
  const promo = Number(product.precoPromocional);
  return promo > 0 && promo < Number(product.preco) ? promo : Number(product.preco);
}

function showMessage(message) {
  detail.innerHTML = `<p class="catalog-message">${escapeHtml(message)}</p>`;
}

function showToast(message) {
  const toast = document.querySelector(".toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.setTimeout(() => toast.classList.remove("is-visible"), 2800);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}
