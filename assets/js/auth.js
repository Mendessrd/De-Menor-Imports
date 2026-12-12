import { getFirebaseServices, isFirebaseConfigured } from "./firebase.js";

const form = document.querySelector("#auth-form");
const feedback = document.querySelector("#auth-feedback");
const mode = document.body.dataset.authMode;
const resetButton = document.querySelector("#reset-password");

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = form.querySelector('[type="submit"]');
  setBusy(submitButton, true);
  setFeedback("");
  try {
    if (!isFirebaseConfigured()) throw new Error("Configure o Firebase para ativar a autenticação.");
    const { auth, authSdk, db, firestore } = await getFirebaseServices();
    const data = new FormData(form);
    const email = String(data.get("email") || "").trim().toLowerCase();
    const password = String(data.get("password") || "");
    if (mode === "register") {
      const name = String(data.get("name") || "").trim().replace(/\s+/g, " ");
      if (name.length < 2 || name.length > 100) throw new Error("Informe seu nome completo.");
      const credential = await authSdk.createUserWithEmailAndPassword(auth, email, password);
      await authSdk.updateProfile(credential.user, { displayName: name });
      await firestore.setDoc(firestore.doc(db, "usuarios", credential.user.uid), {
        nome: name,
        email: credential.user.email,
        telefone: "",
        enderecos: [],
        createdAt: firestore.serverTimestamp(),
        updatedAt: firestore.serverTimestamp(),
      });
    } else {
      await authSdk.signInWithEmailAndPassword(auth, email, password);
    }
    location.assign("./minha-conta.html");
  } catch (error) {
    console.error("Authentication request failed.", error);
    setFeedback(authMessage(error), true);
  } finally {
    setBusy(submitButton, false);
  }
});

resetButton?.addEventListener("click", async () => {
  const email = document.querySelector("#email")?.value.trim().toLowerCase();
  if (!email) {
    setFeedback("Informe seu e-mail para receber o link de recuperação.", true);
    return;
  }
  try {
    if (!isFirebaseConfigured()) throw new Error("Configure o Firebase para ativar a recuperação de senha.");
    const { auth, authSdk } = await getFirebaseServices();
    await authSdk.sendPasswordResetEmail(auth, email);
    setFeedback("Se o e-mail estiver cadastrado, você receberá as instruções de recuperação.");
  } catch (error) {
    console.error("Password reset request failed.", error);
    setFeedback(authMessage(error), true);
  }
});

function authMessage(error) {
  if (error.message?.startsWith("Configure o Firebase") ||
      error.message?.startsWith("Informe")) return error.message;
  const messages = {
    "auth/email-already-in-use": "Este e-mail já possui cadastro. Faça login.",
    "auth/invalid-email": "Informe um e-mail válido.",
    "auth/invalid-credential": "E-mail ou senha incorretos.",
    "auth/weak-password": "Escolha uma senha mais segura, com pelo menos 8 caracteres.",
    "auth/too-many-requests": "Muitas tentativas. Aguarde um momento e tente novamente.",
    "auth/network-request-failed": "Falha de conexão. Verifique sua internet e tente novamente.",
  };
  return messages[error.code] || "Não foi possível concluir a solicitação. Tente novamente.";
}

function setFeedback(message, isError = false) {
  if (!feedback) return;
  feedback.textContent = message;
  feedback.dataset.state = isError ? "error" : "success";
}

function setBusy(button, busy) {
  if (!button) return;
  button.disabled = busy;
  button.setAttribute("aria-busy", String(busy));
}
