import { getFirebaseServices, isFirebaseConfigured } from "./firebase.js";
import { formatPrice } from "./store.js";

const content = document.querySelector("#account-content");
if (!isFirebaseConfigured()) {
  showMessage("Configure o Firebase para acessar sua conta.");
} else {
  initializeAccount().catch((error) => {
    console.error("Could not initialize the account page.", error);
    showMessage("Não foi possível carregar sua conta. Tente novamente.");
  });
}

async function initializeAccount() {
  const { auth, authSdk, db, firestore } = await getFirebaseServices();
  authSdk.onAuthStateChanged(auth, async (user) => {
    if (!user) {
      location.replace("./login.html");
      return;
    }
    try {
      const token = await authSdk.getIdTokenResult(user, true);
      const isAdmin = token.claims.admin === true;
      if (document.body.dataset.accountView === "orders") {
        await renderOrders(user, firestore, db, isAdmin);
      } else {
        await renderProfile(user, auth, authSdk, firestore, db, isAdmin);
      }
    } catch (error) {
      console.error("Could not load account data.", error);
      showMessage("Não foi possível carregar os dados da conta.");
    }
  });
}

async function renderProfile(user, auth, authSdk, firestore, db, isAdmin) {
  const profileRef = firestore.doc(db, "usuarios", user.uid);
  const snapshot = await firestore.getDoc(profileRef);
  const profile = snapshot.exists() ? snapshot.data() : {};
  content.innerHTML = `${renderAccountTabs("profile", isAdmin)}
    <p class="account-email">${escapeHtml(user.email || "")}</p>
    <form class="account-form" id="profile-form"><label for="profile-name">Nome completo</label><input id="profile-name" name="nome" value="${escapeHtml(profile.nome || user.displayName || "")}" required minlength="2" maxlength="100">
      <label for="profile-phone">Telefone</label><input id="profile-phone" name="telefone" type="tel" autocomplete="tel" value="${escapeHtml(profile.telefone || "")}" maxlength="25">
      <div class="account-buttons"><button class="auth-submit" type="submit">SALVAR ALTERAÇÕES ↗</button><button class="auth-secondary" id="logout" type="button">Sair da conta</button></div><p class="form-feedback" id="profile-feedback" aria-live="polite"></p></form>`;
  content.querySelector("#profile-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const nome = String(data.get("nome")).trim();
    const telefone = String(data.get("telefone")).trim();
    const feedback = form.querySelector("#profile-feedback");
    try {
      await firestore.setDoc(profileRef, {
        nome, email: user.email || "", telefone,
        enderecos: profile.enderecos || [],
        updatedAt: firestore.serverTimestamp(),
      }, { merge: true });
      await authSdk.updateProfile(user, { displayName: nome });
      feedback.textContent = "Dados atualizados.";
    } catch (error) {
      console.error("Profile update failed.", error);
      feedback.textContent = "Não foi possível salvar. Tente novamente.";
    }
  });
  content.querySelector("#logout").addEventListener("click", () => authSdk.signOut(auth));
}

async function renderOrders(user, firestore, db, isAdmin) {
  const ordersQuery = firestore.query(
    firestore.collection(db, "pedidos"),
    firestore.where("usuarioId", "==", user.uid),
    firestore.orderBy("criadoEm", "desc"),
    firestore.limit(50),
  );
  const snapshot = await firestore.getDocs(ordersQuery);
  content.innerHTML = renderAccountTabs("orders", isAdmin);
  if (snapshot.empty) {
    content.insertAdjacentHTML("beforeend", '<div class="empty-cart"><p>Você ainda não fez nenhum pedido.</p><a class="button button-dark" href="./produtos.html">EXPLORAR PRODUTOS ↗</a></div>');
    return;
  }
  content.insertAdjacentHTML("beforeend", `<div class="orders-list">${snapshot.docs.map((document) => {
    const order = document.data();
    const date = order.criadoEm?.toDate?.().toLocaleDateString("pt-BR") || "Data indisponível";
    return `<article class="order-card"><div><span class="order-id">PEDIDO ${escapeHtml(document.id.slice(0, 8).toUpperCase())}</span><p>${date}</p></div><span class="order-status">${escapeHtml(order.status || "Em processamento")}</span><strong>${formatPrice(Number(order.total) || 0)}</strong></article>`;
  }).join("")}</div>`);
}

function renderAccountTabs(activeView, isAdmin) {
  return `<nav class="account-tabs" aria-label="Navegação da conta">
    <a class="${activeView === "profile" ? "is-current" : ""}" href="./minha-conta.html">Minha conta</a>
    <a class="${activeView === "orders" ? "is-current" : ""}" href="./pedidos.html">Meus pedidos</a>
    ${isAdmin ? '<a href="./admin/index.html">Painel admin ↗</a>' : ""}
  </nav>`;
}

function showMessage(message) {
  content.innerHTML = `<p class="catalog-message">${escapeHtml(message)}</p>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}
