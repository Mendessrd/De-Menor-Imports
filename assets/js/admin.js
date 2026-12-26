import { getFirebaseServices, isFirebaseConfigured } from "./firebase.js";
import { formatPrice, resolveStoreImage, STORE_CATEGORY_SLUGS } from "./store.js";

const view = document.body.dataset.adminView;
const root = document.querySelector("#admin-content");
const status = document.querySelector("#admin-status");
let services;

if (!isFirebaseConfigured()) {
  setStatus("Configure o Firebase antes de usar a administração.", true);
} else {
  initializeAdmin().catch((error) => {
    console.error("Could not initialize the admin panel.", error);
    setStatus("Não foi possível verificar o acesso administrativo.", true);
  });
}

document.querySelector("#admin-logout")?.addEventListener("click", async () => {
  if (services) await services.authSdk.signOut(services.auth);
});

async function initializeAdmin() {
  services = await getFirebaseServices();
  services.authSdk.onAuthStateChanged(services.auth, async (user) => {
    if (!user) {
      location.replace("../login.html");
      return;
    }
    try {
      const token = await services.authSdk.getIdTokenResult(user, true);
      if (token.claims.admin !== true) {
        setStatus("Acesso negado. Esta área é restrita à equipe autorizada.", true);
        root.innerHTML = "";
        return;
      }
      setStatus(`Acesso autorizado · ${user.email || ""}`);
      await renderView();
    } catch (error) {
      console.error("Admin permission check failed.", error);
      setStatus("Não foi possível validar sua permissão. Entre novamente.", true);
    }
  });
}

async function renderView() {
  const views = {
    dashboard: renderDashboard,
    products: renderProducts,
    "product-form": renderProductForm,
    orders: renderOrders,
    customers: renderCustomers,
    categories: renderCategories,
  };
  await (views[view] || renderDashboard)();
}

async function renderDashboard() {
  const [products, orders, customers] = await Promise.all([
    getDocuments("produtos", 1000),
    getDocuments("pedidos", 1000),
    getDocuments("usuarios", 1000),
  ]);
  const paidOrders = orders.filter((order) => order.pagamentoStatus === "approved");
  const sales = paidOrders.reduce((sum, order) => sum + (Number(order.total) || 0), 0);
  const pending = orders.filter((order) => order.status === "aguardando_pagamento").length;
  const lowStock = products.filter((product) => product.ativo === true && stockTotal(product) <= 5).length;
  root.innerHTML = `<div class="admin-metrics">
    ${metric("Vendas confirmadas", formatPrice(sales), "Pagamentos aprovados")}
    ${metric("Pedidos recebidos", String(orders.length), "Até 1.000 mais recentes")}
    ${metric("Aguardando pagamento", String(pending), "Pedidos pendentes")}
    ${metric("Produtos ativos", String(products.filter((product) => product.ativo === true).length), `${lowStock} com estoque baixo`)}
    ${metric("Clientes cadastrados", String(customers.length), "Até 1.000 registros")}
  </div><div class="admin-panel"><h2>Atalhos</h2><div class="admin-shortcuts"><a href="./cadastrar-produto.html">Cadastrar produto ↗</a><a href="./pedidos.html">Gerenciar pedidos ↗</a><a href="./clientes.html">Consultar clientes ↗</a><a href="./categorias.html">Gerenciar categorias ↗</a></div></div>`;
}

async function renderProducts() {
  const products = await getDocuments("produtos", 250);
  const sorted = products.sort((a, b) => timestampMillis(b.criadoEm) - timestampMillis(a.criadoEm));
  if (!sorted.length) {
    root.innerHTML = '<div class="admin-empty">Nenhum produto cadastrado. <a href="./cadastrar-produto.html">Cadastrar o primeiro produto ↗</a></div>';
    return;
  }
  root.innerHTML = `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Produto</th><th>SKU</th><th>Preço</th><th>Estoque</th><th>Status</th><th>Ações</th></tr></thead><tbody>${sorted.map((product) => `
    <tr><td><span class="admin-product-cell">${product.imagens?.[0] ? `<img src="${escapeHtml(resolveStoreImage(product.imagens[0]))}" alt="" loading="lazy">` : ""}<b>${escapeHtml(product.nome || "Sem nome")}</b></span></td>
      <td>${escapeHtml(product.sku || "—")}</td><td>${formatPrice(Number(product.preco) || 0)}</td><td>${stockTotal(product)}</td><td>${product.ativo ? "Ativo" : "Inativo"}</td>
      <td class="admin-actions"><a href="./editar-produto.html?id=${encodeURIComponent(product.id)}">Editar</a><button type="button" data-delete-product="${escapeHtml(product.id)}">Excluir</button></td></tr>`).join("")}</tbody></table></div>`;
  root.querySelectorAll("[data-delete-product]").forEach((button) => {
    button.addEventListener("click", () => deleteProduct(button.dataset.deleteProduct));
  });
}

async function renderProductForm() {
  const productId = new URLSearchParams(location.search).get("id");
  let product = null;
  if (productId) {
    const snapshot = await services.firestore.getDoc(services.firestore.doc(services.db, "produtos", productId));
    if (!snapshot.exists()) {
      root.innerHTML = '<div class="admin-empty">Produto não encontrado.</div>';
      return;
    }
    product = { id: snapshot.id, ...snapshot.data() };
  }
  const categories = (await getDocuments("categorias", 200))
    .filter((category) => STORE_CATEGORY_SLUGS.includes(category.slug));
  const categoryOptions = categories.map((category) =>
    `<option value="${escapeHtml(category.id)}" data-name="${escapeHtml(category.nome)}" data-slug="${escapeHtml(category.slug || "")}" ${product?.categoriaId === category.id ? "selected" : ""}>${escapeHtml(category.nome)}</option>`).join("");
  const existingImages = (product?.imagens || []).filter((image) =>
    typeof image === "string" && image.trim());
  const existingImagePreviews = existingImages.map((image) => {
    const resolved = resolveStoreImage(image);
    return resolved ? `<img src="${escapeHtml(resolved)}" alt="">` : "";
  }).join("");
  root.innerHTML = `<form id="product-form" class="admin-form">
    <label>Nome do produto<input name="nome" required maxlength="160" value="${escapeHtml(product?.nome || "")}"></label>
    <label>Descrição<textarea name="descricao" rows="5" maxlength="5000">${escapeHtml(product?.descricao || "")}</textarea></label>
    <div class="admin-form-grid"><label>Preço (R$)<input name="preco" type="number" min="0.01" step="0.01" required value="${product ? Number(product.preco) : ""}"></label>
      <label>Preço promocional (R$)<input name="precoPromocional" type="number" min="0" step="0.01" value="${product?.precoPromocional ? Number(product.precoPromocional) : ""}"></label></div>
    <div class="admin-form-grid"><label>Categoria<select name="categoriaId" required><option value="">Selecione</option>${categoryOptions}</select><span class="admin-help">No lançamento: Camisas e Shorts. <a href="./categorias.html">Configurar categorias</a></span></label><label>SKU<input name="sku" maxlength="60" value="${escapeHtml(product?.sku || "")}"></label></div>
    <div class="admin-form-grid"><label>Tamanhos (separados por vírgula)<input name="tamanhos" placeholder="P, M, G, GG" value="${escapeHtml((product?.tamanhos || []).join(", "))}"></label><label>Cores (separadas por vírgula)<input name="cores" placeholder="Preto, Branco" value="${escapeHtml((product?.cores || []).map((color) => typeof color === "string" ? color : color.nome).join(", "))}"></label></div>
    <section class="admin-variants"><h2>Estoque das variações</h2><p>Preencha o estoque para cada combinação de tamanho e cor.</p><div id="variant-fields"></div></section>
    <section class="admin-images">
      <label for="product-images">Imagens do produto</label>
      <input id="product-images" name="imagensArquivos" type="file" accept="image/jpeg,image/png,image/webp" multiple>
      <span class="admin-help">Selecione uma ou mais fotos (JPG, PNG ou WEBP, até 10 MB cada).</span>
      <input name="imagensExistentes" type="hidden" value="${escapeHtml(existingImages.join("\n"))}">
      <div class="admin-image-preview" id="existing-image-preview">${existingImagePreviews}</div>
      <div class="admin-image-preview" id="selected-image-preview"></div>
    </section>
    <label class="admin-checkbox"><input name="ativo" type="checkbox" ${product?.ativo !== false ? "checked" : ""}> Produto ativo e visível na loja</label>
    <p class="admin-feedback" id="product-feedback" aria-live="polite"></p><button class="admin-primary" type="submit">SALVAR PRODUTO ↗</button></form>`;
  if (product) document.querySelector("#product-form-title").textContent = "Editar produto.";
  const form = root.querySelector("#product-form");
  const renderVariantFields = () => createVariantFields(form, product);
  form.querySelector('[name="tamanhos"]').addEventListener("input", renderVariantFields);
  form.querySelector('[name="cores"]').addEventListener("input", renderVariantFields);
  form.querySelector('[name="imagensArquivos"]').addEventListener("change", (event) => {
    const preview = form.querySelector("#selected-image-preview");
    preview.innerHTML = [...event.currentTarget.files].map((file) => {
      const url = URL.createObjectURL(file);
      return `<img src="${escapeHtml(url)}" alt="">`;
    }).join("");
  });
  renderVariantFields();
  form.addEventListener("submit", (event) => saveProduct(event, product));
}

function createVariantFields(form, product) {
  const previousValues = new Map([...form.querySelectorAll("[data-variant]")].map((input) => [
    input.dataset.variant,
    input.value,
  ]));
  const sizes = splitList(form.elements.tamanhos.value);
  const colors = splitList(form.elements.cores.value);
  const variants = sizes.length || colors.length
    ? (sizes.length ? sizes : [""]).flatMap((tamanho) =>
      (colors.length ? colors : [""]).map((cor) => ({ tamanho, cor })))
    : [];
  const stockContainer = form.querySelector("#variant-fields");
  if (!variants.length) {
    const stock = previousValues.get("total") ?? (Number(product?.estoque) || 0);
    stockContainer.innerHTML = `<label>Estoque total<input name="estoque-total" type="number" min="0" step="1" value="${stock}"></label>`;
    const totalInput = stockContainer.querySelector("[name='estoque-total']");
    totalInput.dataset.variant = "total";
    return;
  }
  stockContainer.innerHTML = variants.map((variant) => {
    const title = [variant.tamanho, variant.cor].filter(Boolean).join(" / ");
    const key = `${variant.tamanho}::${variant.cor}`;
    const old = product?.variacoes?.find((item) => item.tamanho === variant.tamanho && item.cor === variant.cor);
    const quantity = previousValues.get(key) ?? (Number(old?.estoque) || 0);
    return `<label class="variant-stock">${escapeHtml(title)}<input type="number" min="0" step="1" data-variant="${escapeHtml(key)}" value="${quantity}"></label>`;
  }).join("");
}

async function uploadProductImages(files, productId) {
  const selectedFiles = [...files];
  if (!selectedFiles.length) return [];
  const maxSize = 10 * 1024 * 1024;
  const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  for (const file of selectedFiles) {
    if (!allowedTypes.has(file.type)) {
      throw new Error(`Formato inválido: ${file.name}. Use JPG, PNG ou WEBP.`);
    }
    if (file.size > maxSize) {
      throw new Error(`A imagem ${file.name} ultrapassa o limite de 10 MB.`);
    }
  }
  const storageSdk = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js");
  const storage = storageSdk.getStorage(services.app);
  return Promise.all(selectedFiles.map(async (file, index) => {
    const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const safeName = file.name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9._-]/g, "-")
      .replace(/^-+|-+$/g, "") || `imagem-${index + 1}.${extension}`;
    const path = `produtos/${productId}/${Date.now()}-${index}-${safeName}`;
    const imageRef = storageSdk.ref(storage, path);
    await storageSdk.uploadBytes(imageRef, file, {
      contentType: file.type,
    });
    return storageSdk.getDownloadURL(imageRef);
  }));
}

async function saveProduct(event, existingProduct) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('[type="submit"]');
  const feedback = form.querySelector("#product-feedback");
  button.disabled = true;
  feedback.textContent = "";
  try {
    const data = new FormData(form);
    const name = String(data.get("nome") || "").trim();
    const price = Number(data.get("preco"));
    const promo = Number(data.get("precoPromocional")) || 0;
    if (name.length < 2 || !Number.isFinite(price) || price <= 0 ||
        (promo > 0 && promo >= price)) {
      throw new Error("Confira o nome e os preços. O preço promocional deve ser menor que o normal.");
    }
    const sizes = splitList(data.get("tamanhos"));
    const colors = splitList(data.get("cores"));
    const variationInputs = [...form.querySelectorAll("[data-variant]")];
    const variations = variationInputs.map((input) => {
      const [tamanho, cor] = input.dataset.variant.split("::");
      return { tamanho, cor, estoque: Math.max(0, Math.floor(Number(input.value) || 0)) };
    });
    const stock = variations.length
      ? variations.reduce((sum, variation) => sum + variation.estoque, 0)
      : Math.max(0, Math.floor(Number(form.elements["estoque-total"].value) || 0));
    const category = form.elements.categoriaId.selectedOptions[0];
    if (!STORE_CATEGORY_SLUGS.includes(category.dataset.slug)) {
      throw new Error("Escolha a categoria Camisas ou Shorts.");
    }
    const productId = existingProduct?.id || services.firestore.doc(services.firestore.collection(services.db, "produtos")).id;
    feedback.textContent = "Enviando imagens...";
    const uploadedImages = await uploadProductImages(form.elements.imagensArquivos.files, productId);
    const existingImages = String(data.get("imagensExistentes") || "")
      .split("\n")
      .map((image) => image.trim())
      .filter(Boolean);
    const images = [...existingImages, ...uploadedImages];
    if (!images.length) {
      throw new Error("Selecione pelo menos uma imagem do produto.");
    }
    const product = {
      nome: name,
      descricao: String(data.get("descricao") || "").trim(),
      preco: price,
      precoPromocional: promo,
      categoriaId: category.value,
      categoriaNome: category.value ? category.dataset.name : "",
      categoriaSlug: category.value ? category.dataset.slug : "",
      imagens: images,
      tamanhos: sizes,
      cores: colors,
      variacoes: variations,
      estoque: stock,
      sku: String(data.get("sku") || "").trim(),
      ativo: data.get("ativo") === "on",
      atualizadoEm: services.firestore.serverTimestamp(),
      criadoEm: existingProduct?.criadoEm || services.firestore.serverTimestamp(),
    };
    await services.firestore.setDoc(
      services.firestore.doc(services.db, "produtos", productId),
      product,
    );
    location.assign("./produtos.html");
  } catch (error) {
    console.error("Product could not be saved.", error);
    feedback.textContent = error.message || "Não foi possível salvar. Verifique a conexão e tente novamente.";
  } finally {
    button.disabled = false;
  }
}

async function renderOrders() {
  const orders = await getDocuments("pedidos", 250);
  if (!orders.length) {
    root.innerHTML = '<div class="admin-empty">Ainda não há pedidos.</div>';
    return;
  }
  root.innerHTML = `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Pedido</th><th>Cliente</th><th>Data</th><th>Pagamento</th><th>Total</th><th>Entrega</th></tr></thead><tbody>${orders.map((order) => {
    const date = order.criadoEm?.toDate?.().toLocaleDateString("pt-BR") || "—";
    const next = { pago: "separando", separando: "enviado", enviado: "entregue" }[order.status];
    return `<tr><td><details><summary>${escapeHtml(order.id.slice(0, 9))}</summary><div class="admin-order-details">${(order.itens || []).map((item) => `<p>${Number(item.quantidade)} × ${escapeHtml(item.nome)} ${escapeHtml(item.tamanho || "")} ${escapeHtml(item.cor || "")}</p>`).join("")}<p>${escapeHtml(order.endereco?.rua || "")} ${escapeHtml(order.endereco?.numero || "")}, ${escapeHtml(order.endereco?.cidade || "")}</p></div></details></td>
      <td>${escapeHtml(order.email || order.usuarioId || "—")}</td><td>${date}</td><td>${escapeHtml(order.pagamentoStatus || "—")}</td><td>${formatPrice(Number(order.total) || 0)}</td>
      <td>${next ? `<button class="admin-small-button" type="button" data-order-id="${escapeHtml(order.id)}" data-next-status="${next}">Marcar ${statusLabel(next)}</button>` : escapeHtml(statusLabel(order.status))}</td></tr>`;
  }).join("")}</tbody></table></div>`;
  root.querySelectorAll("[data-order-id]").forEach((button) => {
    button.addEventListener("click", () => advanceOrder(button));
  });
}

async function advanceOrder(button) {
  button.disabled = true;
  try {
    await services.firestore.updateDoc(
      services.firestore.doc(services.db, "pedidos", button.dataset.orderId),
      {
        status: button.dataset.nextStatus,
        atualizadoEm: services.firestore.serverTimestamp(),
      },
    );
    await renderOrders();
  } catch (error) {
    console.error("Order status update failed.", error);
    setStatus("Não foi possível atualizar o pedido. Verifique a permissão e tente novamente.", true);
    button.disabled = false;
  }
}

async function renderCustomers() {
  const customers = await getDocuments("usuarios", 250);
  if (!customers.length) {
    root.innerHTML = '<div class="admin-empty">Nenhum cliente cadastrado.</div>';
    return;
  }
  root.innerHTML = `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Nome</th><th>Celular</th><th>Cadastro</th></tr></thead><tbody>${customers.map((customer) => {
    const date = customer.createdAt?.toDate?.().toLocaleDateString("pt-BR") || "—";
    return `<tr><td>${escapeHtml(customer.nome || "—")}</td><td>${escapeHtml(customer.email || "—")}</td><td>${escapeHtml(customer.telefone || "—")}</td><td>${date}</td></tr>`;
  }).join("")}</tbody></table></div>`;
}

async function renderCategories() {
  const categories = await getDocuments("categorias", 250);
  const missingStarterCategories = [
    { id: "camisas", nome: "Camisas", slug: "camisas" },
    { id: "shorts", nome: "Shorts", slug: "shorts" },
  ].filter((starter) => !categories.some((category) => category.slug === starter.slug));
  root.innerHTML = `${missingStarterCategories.length ? '<button class="admin-small-button starter-categories" id="seed-starter-categories" type="button">ADICIONAR CATEGORIAS INICIAIS: CAMISAS E SHORTS</button>' : ""}
    <form id="category-form" class="admin-category-form"><label>Nova categoria<input name="name" required maxlength="80" placeholder="Ex.: Camisas"></label><button class="admin-primary" type="submit">ADICIONAR +</button></form>
    <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Categoria</th><th>Slug</th><th>Status</th><th>Ações</th></tr></thead><tbody>${categories.map((category) => `<tr><td>${escapeHtml(category.nome || "")}</td><td>${escapeHtml(category.slug || "")}</td><td>${category.ativo ? "Ativa" : "Inativa"}</td><td class="admin-actions"><button type="button" data-edit-category="${escapeHtml(category.id)}">Editar</button><button type="button" data-delete-category="${escapeHtml(category.id)}">Excluir</button></td></tr>`).join("")}</tbody></table></div><p class="admin-feedback" id="category-feedback" aria-live="polite"></p>`;
  root.querySelector("#category-form").addEventListener("submit", createCategory);
  root.querySelector("#seed-starter-categories")?.addEventListener("click", () => seedStarterCategories(missingStarterCategories));
  root.querySelectorAll("[data-edit-category]").forEach((button) =>
    button.addEventListener("click", () => editCategory(button.dataset.editCategory, categories)));
  root.querySelectorAll("[data-delete-category]").forEach((button) =>
    button.addEventListener("click", () => deleteCategory(button.dataset.deleteCategory)));
}

async function seedStarterCategories(categories) {
  try {
    await Promise.all(categories.map((category) => services.firestore.setDoc(
      services.firestore.doc(services.db, "categorias", category.id),
      { ...category, ativo: true, criadoEm: services.firestore.serverTimestamp() },
    )));
    await renderCategories();
  } catch (error) {
    console.error("Could not create the initial store categories.", error);
    setStatus("Não foi possível criar as categorias iniciais.", true);
  }
}

async function createCategory(event) {
  event.preventDefault();
  const name = String(new FormData(event.currentTarget).get("name") || "").trim();
  if (!name) return;
  const slug = slugify(name);
  try {
    const id = services.firestore.doc(services.firestore.collection(services.db, "categorias")).id;
    await services.firestore.setDoc(services.firestore.doc(services.db, "categorias", id), {
      nome: name, slug, ativo: true, criadoEm: services.firestore.serverTimestamp(),
    });
    await renderCategories();
  } catch (error) {
    console.error("Category creation failed.", error);
    setStatus("Não foi possível criar a categoria.", true);
  }
}

async function editCategory(id, categories) {
  const category = categories.find((item) => item.id === id);
  const name = prompt("Nome da categoria:", category?.nome || "");
  if (name === null) return;
  if (name.trim().length < 2) {
    setStatus("O nome da categoria deve ter pelo menos 2 caracteres.", true);
    return;
  }
  try {
    await services.firestore.updateDoc(services.firestore.doc(services.db, "categorias", id), {
      nome: name.trim(), slug: slugify(name), atualizadoEm: services.firestore.serverTimestamp(),
    });
    await renderCategories();
  } catch (error) {
    console.error("Category update failed.", error);
    setStatus("Não foi possível atualizar a categoria.", true);
  }
}

async function deleteCategory(id) {
  if (!confirm("Excluir esta categoria? Esta ação não pode ser desfeita.")) return;
  try {
    const products = await services.firestore.getDocs(services.firestore.query(
      services.firestore.collection(services.db, "produtos"),
      services.firestore.where("categoriaId", "==", id),
      services.firestore.limit(1),
    ));
    if (!products.empty) {
      setStatus("A categoria está em uso por produtos. Altere os produtos antes de excluir.", true);
      return;
    }
    await services.firestore.deleteDoc(services.firestore.doc(services.db, "categorias", id));
    await renderCategories();
  } catch (error) {
    console.error("Category deletion failed.", error);
    setStatus("Não foi possível excluir a categoria.", true);
  }
}

async function deleteProduct(id) {
  if (!confirm("Excluir este produto? Esta ação não pode ser desfeita.")) return;
  try {
    await services.firestore.deleteDoc(services.firestore.doc(services.db, "produtos", id));
    await renderProducts();
  } catch (error) {
    console.error("Product deletion failed.", error);
    setStatus("Não foi possível excluir o produto.", true);
  }
}

async function getDocuments(collectionName, max) {
  const snapshot = await services.firestore.getDocs(services.firestore.query(
    services.firestore.collection(services.db, collectionName),
    services.firestore.limit(max),
  ));
  return snapshot.docs.map((document) => ({ id: document.id, ...document.data() }));
}

function metric(title, value, note) {
  return `<article class="admin-metric"><span>${escapeHtml(title)}</span><strong>${escapeHtml(value)}</strong><small>${escapeHtml(note)}</small></article>`;
}

function stockTotal(product) {
  if (Array.isArray(product.variacoes) && product.variacoes.length) {
    return product.variacoes.reduce((sum, variant) => sum + (Number(variant.estoque) || 0), 0);
  }
  return Number(product.estoque) || 0;
}

function splitList(value) {
  return [...new Set(String(value || "").split(",").map((item) => item.trim()).filter(Boolean))].slice(0, 30);
}

function slugify(value) {
  return String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function productImageName(value) {
  const path = String(value || "");
  const match = path.match(/^\/?assets\/img\/products\/([^/]+)$/);
  return match?.[1] || "";
}

function parseProductImageNames(value) {
  const names = [...new Set(String(value || "")
    .split(/[\n,]/)
    .map((name) => name.trim())
    .filter(Boolean))];
  if (!names.length || names.some((name) =>
    !/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}\.(jpg|jpeg|png|webp)$/i.test(name))) {
    throw new Error("Informe ao menos uma imagem local JPG, PNG ou WEBP usando somente o nome do arquivo.");
  }
  return names.map((name) => `assets/img/products/${name}`);
}

function statusLabel(statusValue) {
  const labels = { pago: "Pago", separando: "Em separação", enviado: "Enviado", entregue: "Entregue" };
  return labels[statusValue] || String(statusValue || "—").replaceAll("_", " ");
}

function timestampMillis(timestamp) {
  if (timestamp?.toMillis) return timestamp.toMillis();
  const parsed = Date.parse(timestamp || "");
  return Number.isFinite(parsed) ? parsed : 0;
}

function setStatus(message, isError = false) {
  if (!status) return;
  status.textContent = message;
  status.dataset.state = isError ? "error" : "info";
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}
