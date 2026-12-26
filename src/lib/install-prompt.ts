export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export const INSTALL_DISMISSED_KEY = "dt-install-dismissed";

type State = { open: boolean; event: BeforeInstallPromptEvent | null };
const initial: State = { open: false, event: null };
let state: State = initial;
let initialized = false;
const listeners = new Set<() => void>();

declare global {
  interface Window {
    __dtInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

function update(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function dismissed() {
  try {
    return localStorage.getItem(INSTALL_DISMISSED_KEY) === "1" || sessionStorage.getItem(INSTALL_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissInstallPrompt() {
  try {
    localStorage.setItem(INSTALL_DISMISSED_KEY, "1");
  } catch {
    try {
      sessionStorage.setItem(INSTALL_DISMISSED_KEY, "1");
    } catch {
      // Keep the in-memory dismissal when browser storage is unavailable.
    }
  }
  update({ open: false });
}

function initialize() {
  if (initialized) return;
  initialized = true;
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  state = { open: !standalone && !dismissed(), event: window.__dtInstallPrompt ?? null };

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    update({ event: e as BeforeInstallPromptEvent });
  });
  window.addEventListener("appinstalled", () => {
    update({ event: null });
    dismissInstallPrompt();
  });
  window.addEventListener("storage", (e) => {
    if (e.key === INSTALL_DISMISSED_KEY && e.newValue === "1") update({ open: false });
  });
}

export function subscribeInstallPrompt(listener: () => void) {
  initialize();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getInstallPrompt() {
  return state;
}

export function getServerInstallPrompt() {
  return initial;
}

export function clearInstallEvent() {
  window.__dtInstallPrompt = null;
  update({ event: null });
}
