export const STORE_CATEGORY_SLUGS = Object.freeze(["camisas", "shorts"]);
const storeRootUrl = new URL("../../", import.meta.url);

export function isStoreProduct(product) {
  return product?.ativo === true && STORE_CATEGORY_SLUGS.includes(product.categoriaSlug);
}

export function resolveStoreImage(image) {
  const value = typeof image === "string" ? image.trim() : "";
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  if (/^(?:data|javascript):/i.test(value) || value.startsWith("//")) return "";
  return new URL(value.replace(/^\.?\//, "").replace(/^\/+/, ""), storeRootUrl).href;
}

export function getEffectivePrice(product) {
  const price = Number(product.preco);
  const promotionalPrice = Number(product.precoPromocional);
  return promotionalPrice > 0 && promotionalPrice < price ? promotionalPrice : price;
}

export function formatPrice(value) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

export function readCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem("dmi-cart") || "[]");
    if (!Array.isArray(parsed)) {
      console.error("O carrinho salvo não está em um formato válido.");
      return [];
    }
    const validItems = parsed.filter((item) =>
      item && typeof item.lineId === "string" &&
      typeof item.produtoId === "string" &&
      typeof item.nome === "string" &&
      Number.isInteger(Number(item.quantidade)) &&
      Number(item.quantidade) >= 1 && Number(item.quantidade) <= 20 &&
      Number.isFinite(Number(item.preco)) && Number(item.preco) >= 0);
    if (validItems.length !== parsed.length) {
      console.error("Itens inválidos do carrinho salvo foram descartados.");
    }
    return validItems.map((item) => ({
      ...item,
      quantidade: Number(item.quantidade),
      preco: Number(item.preco),
      imagem: typeof item.imagem === "string" ? item.imagem : "",
      tamanho: typeof item.tamanho === "string" ? item.tamanho : "",
      cor: typeof item.cor === "string" ? item.cor : "",
    }));
  } catch (error) {
    console.error("O carrinho salvo não pôde ser lido.", error);
    return [];
  }
}

export function updateCartCount() {
  const quantity = readCart().reduce((sum, item) => sum + (Number(item.quantidade) || 0), 0);
  document.querySelectorAll(".cart-count").forEach((counter) => {
    counter.textContent = String(quantity);
  });
  document.querySelectorAll(".cart-link").forEach((link) => {
    link.setAttribute("aria-label", `Carrinho, ${quantity} ${quantity === 1 ? "item" : "itens"}`);
  });
}
