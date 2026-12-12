import { formatPrice, readCart, updateCartCount } from "./store.js";
import { storeConfig } from "./store-config.js";

const checkoutState = document.querySelector("#checkout-state");
const cart = readCart();

updateCartCount();

if (!cart.length) {
  checkoutState.innerHTML = '<p class="catalog-message">Sua sacola está vazia. <a href="./produtos.html">Escolha seus produtos</a> para montar um pedido.</p>';
} else {
  renderCheckout();
}

function renderCheckout() {
  const subtotal = cart.reduce((sum, item) => sum + item.preco * item.quantidade, 0);
  const paymentOptions = storeConfig.paymentMethods
    .map((method) => `<option value="${escapeHtml(method)}">${escapeHtml(method)}</option>`)
    .join("");

  checkoutState.innerHTML = `
    <div class="checkout-layout">
      <form class="checkout-form" id="checkout-form">
        <h2>Seus dados para entrega</h2>
        <label for="customer-name">NOME COMPLETO</label>
        <input id="customer-name" name="name" autocomplete="name" maxlength="120" required>
        <div class="checkout-address-grid">
          <label for="customer-cep">CEP
            <input id="customer-cep" name="cep" autocomplete="postal-code" inputmode="numeric" maxlength="9" pattern="[0-9.\\-]{8,9}" placeholder="00000-000" required>
          </label>
          <label for="customer-state">ESTADO (UF)
            <input id="customer-state" name="state" autocomplete="address-level1" maxlength="2" pattern="[A-Za-z]{2}" required>
          </label>
        </div>
        <label for="customer-street">RUA / AVENIDA</label>
        <input id="customer-street" name="street" autocomplete="address-line1" maxlength="120" required>
        <div class="checkout-address-grid">
          <label for="customer-number">NÚMERO
            <input id="customer-number" name="number" maxlength="20" required>
          </label>
          <label for="customer-neighborhood">BAIRRO
            <input id="customer-neighborhood" name="neighborhood" maxlength="80" required>
          </label>
        </div>
        <label for="customer-city">CIDADE</label>
        <input id="customer-city" name="city" autocomplete="address-level2" maxlength="80" required>
        <label for="customer-complement">COMPLEMENTO (OPCIONAL)</label>
        <input id="customer-complement" name="complement" autocomplete="address-line2" maxlength="120">
        <label for="payment-method">FORMA DE PAGAMENTO</label>
        <select id="payment-method" name="paymentMethod" required>
          <option value="" selected disabled>Selecione como prefere pagar</option>
          ${paymentOptions}
        </select>
        <p class="form-feedback checkout-feedback" id="checkout-feedback" aria-live="polite"></p>
        <button class="auth-submit" type="submit">ABRIR WHATSAPP <span aria-hidden="true">↗</span></button>
      </form>
      <aside class="checkout-summary">
        <h2>Resumo do pedido</h2>
        ${cart.map((item) => `
          <div>
            <span>${item.quantidade} × ${escapeHtml(item.nome)}${item.tamanho ? ` · ${escapeHtml(item.tamanho)}` : ""}${item.cor ? ` · ${escapeHtml(item.cor)}` : ""}</span>
            <strong>${formatPrice(item.preco * item.quantidade)}</strong>
          </div>`).join("")}
        <div><span>Subtotal estimado</span><strong>${formatPrice(subtotal)}</strong></div>
        <div><span>Frete</span><strong>A combinar</strong></div>
        <div class="checkout-total"><span>Total final</span><strong>A confirmar</strong></div>
        <p>O WhatsApp abrirá com a mensagem preenchida. Confira os dados e toque em <strong>Enviar</strong> para a loja receber seu pedido. Preço, estoque, frete e total serão confirmados pela equipe. O carrinho não será apagado automaticamente.</p>
      </aside>
    </div>`;

  checkoutState.querySelector("#checkout-form").addEventListener("submit", handleCheckout);
}

function handleCheckout(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);
  const paymentMethod = String(formData.get("paymentMethod") || "");
  const feedback = form.querySelector("#checkout-feedback");
  const button = form.querySelector("button[type='submit']");
  const phone = String(storeConfig.whatsappNumber).replace(/\D/g, "");

  if (!/^\d{10,15}$/.test(phone)) {
    showFeedback(feedback, "O WhatsApp da loja não está configurado corretamente.", "error");
    return;
  }
  if (!storeConfig.paymentMethods.includes(paymentMethod)) {
    showFeedback(feedback, "Selecione uma forma de pagamento.", "error");
    return;
  }

  const name = cleanText(formData.get("name"), 120);
  const cep = cleanText(formData.get("cep"), 9).replace(/\D/g, "");
  const state = cleanText(formData.get("state"), 2).toUpperCase();
  const street = cleanText(formData.get("street"), 120);
  const number = cleanText(formData.get("number"), 20);
  const neighborhood = cleanText(formData.get("neighborhood"), 80);
  const city = cleanText(formData.get("city"), 80);
  const complement = cleanText(formData.get("complement"), 120);

  if (!name || !/^\d{8}$/.test(cep) || !/^[A-Z]{2}$/.test(state) ||
      !street || !number || !neighborhood || !city) {
    showFeedback(feedback, "Confira seus dados e o endereço de entrega.", "error");
    return;
  }

  const subtotal = cart.reduce((sum, item) => sum + item.preco * item.quantidade, 0);
  const itemLines = cart.map((item) => {
    const variation = [item.tamanho, item.cor].filter(Boolean).map((value) => cleanText(value, 50));
    const options = variation.length ? ` (${variation.join(" / ")})` : "";
    return `- ${item.quantidade}x ${cleanText(item.nome, 150)}${options} — ${formatPrice(item.preco * item.quantidade)}`;
  });
  const address = `${street}, ${number}${complement ? `, ${complement}` : ""} — ${neighborhood}, ${city}/${state} — CEP ${cep}`;
  const message = [
    "*PEDIDO PELO SITE — DE MENOR IMPORTS*",
    "",
    `*Cliente:* ${name}`,
    `*Endereço de entrega:* ${address}`,
    `*Forma de pagamento desejada:* ${paymentMethod}`,
    "",
    "*Itens:*",
    ...itemLines,
    "",
    `*Subtotal estimado:* ${formatPrice(subtotal)}`,
    "*Frete e total final:* a confirmar com a loja",
    "",
    "Por favor, confirmem disponibilidade, frete e valor final. Sei que o pedido só será recebido pela loja depois que eu enviar esta mensagem.",
  ].join("\n");

  const whatsappUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  showFeedback(feedback, "Abrindo o WhatsApp. Revise a mensagem e toque em Enviar para concluir.", "success");
  button.disabled = true;
  window.location.assign(whatsappUrl);
}

function cleanText(value, maxLength) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function showFeedback(element, message, state) {
  element.textContent = message;
  element.dataset.state = state;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}
