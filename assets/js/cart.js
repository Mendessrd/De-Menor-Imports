import { formatPrice, readCart, resolveStoreImage, updateCartCount } from "./store.js";

const cartContent = document.querySelector("#cart-content");
const menuButton = document.querySelector(".menu-toggle");
menuButton?.addEventListener("click", () => {
  const isOpen = menuButton.getAttribute("aria-expanded") !== "true";
  menuButton.setAttribute("aria-expanded", String(isOpen));
  document.querySelector("#primary-nav")?.classList.toggle("is-open", isOpen);
});
cartContent?.addEventListener("click", handleCartClick);
cartContent?.addEventListener("change", handleQuantityChange);
updateCartCount();
renderCart();

function renderCart() {
  const cart = readCart();
  if (!cart.length) {
    cartContent.innerHTML = '<div class="empty-cart"><p>Seu carrinho ainda está vazio.</p><a class="button button-dark" href="./produtos.html">EXPLORAR PRODUTOS <span aria-hidden="true">↗</span></a></div>';
    return;
  }
  const subtotal = cart.reduce((sum, item) => sum + Number(item.preco) * Number(item.quantidade), 0);
  cartContent.innerHTML = `<div class="cart-layout"><div class="cart-lines">${cart.map((item) => `
    <article class="cart-item" data-line-id="${escapeHtml(item.lineId)}">
      <a class="cart-item-image" href="./produto.html?id=${encodeURIComponent(item.produtoId)}">${resolveStoreImage(item.imagem) ? `<img src="${escapeHtml(resolveStoreImage(item.imagem))}" alt="${escapeHtml(item.nome)}" loading="lazy">` : '<span>SEM IMAGEM</span>'}</a>
      <div class="cart-item-info"><a href="./produto.html?id=${encodeURIComponent(item.produtoId)}" class="cart-item-name">${escapeHtml(item.nome)}</a>
        <p>${[item.tamanho && `Tamanho: ${escapeHtml(item.tamanho)}`, item.cor && `Cor: ${escapeHtml(item.cor)}`].filter(Boolean).join(" · ") || "Produto"}</p>
        <label class="sr-only" for="quantity-${escapeHtml(item.lineId)}">Quantidade de ${escapeHtml(item.nome)}</label>
        <input id="quantity-${escapeHtml(item.lineId)}" class="cart-quantity" type="number" min="1" max="20" value="${Number(item.quantidade)}" inputmode="numeric">
        <button class="remove-item" type="button" data-action="remove">REMOVER</button>
      </div>
      <strong class="cart-line-price">${formatPrice(Number(item.preco) * Number(item.quantidade))}</strong>
    </article>`).join("")}</div>
    <aside class="cart-summary"><h2>Resumo do pedido</h2><div><span>Subtotal estimado</span><strong>${formatPrice(subtotal)}</strong></div><div><span>Frete</span><span>A combinar no WhatsApp</span></div><p>Preço, disponibilidade e frete serão confirmados pela loja antes de concluir o pedido.</p><a class="button button-dark checkout-disabled" href="./checkout.html">CONTINUAR PARA O WHATSAPP <span aria-hidden="true">↗</span></a></aside></div>`;
}

function handleCartClick(event) {
  const button = event.target.closest("[data-action='remove']");
  if (!button) return;
  const item = button.closest(".cart-item");
  const lineId = item?.dataset.lineId;
  const next = readCart().filter((entry) => entry.lineId !== lineId);
  persistCart(next);
}

function handleQuantityChange(event) {
  if (!event.target.matches(".cart-quantity")) return;
  const item = event.target.closest(".cart-item");
  const lineId = item?.dataset.lineId;
  const quantity = Number(event.target.value);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    event.target.value = "1";
  }
  const next = readCart().map((entry) => entry.lineId === lineId
    ? { ...entry, quantidade: Number(event.target.value) }
    : entry);
  persistCart(next);
}

function persistCart(cart) {
  try {
    localStorage.setItem("dmi-cart", JSON.stringify(cart));
  } catch (error) {
    console.error("Não foi possível atualizar o carrinho.", error);
    showToast("Não foi possível atualizar o carrinho neste navegador.");
    return;
  }
  updateCartCount();
  renderCart();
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
