import type { Auth, ConfirmationResult, RecaptchaVerifier } from "firebase/auth";

export type FirebaseWebConfig = {
  apiKey: string;
  projectId: string;
  authDomain: string;
  appId?: string;
};

let instance: { key: string; auth: Auth } | null = null;

export async function loadFirebase() {
  const [app, auth] = await Promise.all([import("firebase/app"), import("firebase/auth")]);
  return { app, auth };
}

async function ensureAuth(config: FirebaseWebConfig) {
  const { app, auth: sdk } = await loadFirebase();
  const key = JSON.stringify(config);
  if (!instance || instance.key !== key) {
    const name = `dwaartak-${config.projectId}`;
    const existing = app.getApps().find((a) => a.name === name);
    if (existing) await app.deleteApp(existing);
    const firebaseApp = app.initializeApp(config, name);
    const auth = sdk.initializeAuth(firebaseApp, { persistence: sdk.inMemoryPersistence });
    instance = { key, auth };
  }
  return { auth: instance.auth, sdk };
}

export function createFirebasePhoneClient() {
  let confirmation: ConfirmationResult | null = null;
  let challengeId = "";
  let verifiedToken: string | null = null;
  let verifier: RecaptchaVerifier | null = null;
  let verifierElement: HTMLDivElement | null = null;
  let prepared: Promise<void> | null = null;
  let generation = 0;
  let lastConfig: FirebaseWebConfig | null = null;
  let lastContainer: HTMLElement | null = null;
  let lastLang = "en";

  function clearVerifier() {
    try {
      verifier?.clear();
    } catch {
      // The widget may already have been removed.
    }
    verifierElement?.remove();
    verifier = null;
    verifierElement = null;
    prepared = null;
  }

  async function clearFirebaseSession() {
    if (!instance?.auth.currentUser) return;
    const { auth } = await loadFirebase();
    await auth.signOut(instance.auth).catch(() => {});
  }

  function reset() {
    generation++;
    confirmation = null;
    challengeId = "";
    verifiedToken = null;
    clearVerifier();
    void clearFirebaseSession().catch(() => {});
  }

  /** Loads Firebase and draws invisible reCAPTCHA before the user taps Get OTP. */
  async function prepare(config: FirebaseWebConfig, container: HTMLElement, lang: string) {
    lastConfig = config;
    lastContainer = container;
    lastLang = lang;
    if (prepared) return prepared;
    const current = generation;
    prepared = (async () => {
      const { auth, sdk } = await ensureAuth(config);
      if (current !== generation) throw new Error("cancelled");
      auth.languageCode = lang === "hi" ? "hi" : "en";
      try {
        verifier?.clear();
      } catch {
        // Replace any previous widget.
      }
      verifierElement?.remove();
      verifierElement = document.createElement("div");
      container.appendChild(verifierElement);
      verifier = new sdk.RecaptchaVerifier(auth, verifierElement, { size: "invisible" });
      await verifier.render();
    })();
    try {
      await prepared;
    } catch (error) {
      if (current === generation) clearVerifier();
      throw error;
    }
  }

  async function send(config: FirebaseWebConfig, phone: string, challenge: string, container: HTMLElement, lang: string) {
    confirmation = null;
    challengeId = "";
    verifiedToken = null;

    await prepare(config, container, lang);
    const current = ++generation;
    const { auth, sdk } = await ensureAuth(config);
    if (auth.currentUser) await sdk.signOut(auth);
    if (!verifier) throw new Error("recaptcha");
    try {
      const result = await sdk.signInWithPhoneNumber(auth, `+${phone}`, verifier);
      if (current !== generation) throw new Error("cancelled");
      confirmation = result;
      challengeId = challenge;
    } finally {
      if (current === generation) {
        clearVerifier();
        if (lastConfig && lastContainer) void prepare(lastConfig, lastContainer, lastLang).catch(() => {});
      }
    }
  }

  async function confirm(code: string) {
    if (!confirmation) throw Object.assign(new Error("expired"), { code: "auth/code-expired" });
    if (!verifiedToken) {
      const current = generation;
      const credential = await confirmation.confirm(code);
      const token = await credential.user.getIdToken();
      if (current !== generation) throw new Error("cancelled");
      verifiedToken = token;
    }
    // Retain the token until completion so a network failure can be retried.
    return { idToken: verifiedToken, challengeId };
  }

  return { prepare, send, confirm, reset };
}

export function firebaseErrorCode(error: unknown): string {
  if (error && typeof error === "object" && "code" in error && typeof error.code === "string") return error.code;
  return "";
}
