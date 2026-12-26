import { firebaseConfig } from "./firebase-config.js";

let servicesPromise;

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("COLE_"));
}

export function getFirebaseServices() {
  if (!isFirebaseConfigured()) {
    throw new Error("Firebase ainda não foi configurado. Consulte README.md.");
  }
  servicesPromise ??= Promise.all([
    import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-check.js"),
    import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js"),
    import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js"),
    import("https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js"),
  ]).then(([appSdk, appCheckSdk, firestore, auth, storageSdk]) => {
    const app = appSdk.initializeApp(firebaseConfig);
    const appCheck = firebaseConfig.appCheckSiteKey && !firebaseConfig.appCheckSiteKey.startsWith("COLE_")
      ? appCheckSdk.initializeAppCheck(app, {
        provider: new appCheckSdk.ReCaptchaV3Provider(firebaseConfig.appCheckSiteKey),
        isTokenAutoRefreshEnabled: true,
      })
      : null;
    return {
      app,
      appCheck,
      db: firestore.getFirestore(app),
      auth: auth.getAuth(app),
      firestore,
      authSdk: auth,
      storage: storageSdk.getStorage(app),
      storageSdk,
    };
  });
  return servicesPromise;
}
