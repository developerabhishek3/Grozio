export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void> | void;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export const INSTALL_DISMISSED_KEY = "dt-install-dismissed";

type State = {
  open: boolean;
  event: BeforeInstallPromptEvent | null;
  ready: boolean;
  installed: boolean;
  instructions: boolean;
  busy: boolean;
};
const initial: State = { open: false, event: null, ready: false, installed: false, instructions: false, busy: false };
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

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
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
  update({ open: false, instructions: false });
}

function initialize() {
  if (initialized) return;
  initialized = true;
  const standalone = isStandalone();

  state = {
    ...initial,
    ready: true,
    installed: standalone,
    open: !standalone && !dismissed(),
    event: window.__dtInstallPrompt ?? null,
  };

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    const event = e as BeforeInstallPromptEvent;
    window.__dtInstallPrompt = event;
    update({ event, installed: isStandalone() });
  });
  window.addEventListener("appinstalled", () => {
    clearInstallEvent();
    update({ installed: true });
    dismissInstallPrompt();
  });
  window.addEventListener("pageshow", () => {
    if (isStandalone() !== state.installed && isStandalone()) {
      update({ installed: true, open: false, instructions: false });
    }
  });
  window.addEventListener("storage", (e) => {
    if (e.key === INSTALL_DISMISSED_KEY && e.newValue === "1") update({ open: false, instructions: false });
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

/** Must be called directly from a click so the browser retains the user gesture. */
export async function installApp() {
  initialize();
  if (state.busy) return;
  const event = state.event ?? window.__dtInstallPrompt ?? null;
  if (!event) {
    update({ open: true, instructions: true });
    return;
  }

  update({ busy: true });
  try {
    await event.prompt();
    const choice = await event.userChoice;
    if (state.event === event) clearInstallEvent();
    if (choice.outcome === "accepted") {
      update({ installed: true });
      dismissInstallPrompt();
    } else {
      update({ open: true, instructions: true });
    }
  } catch {
    if (state.event === event) clearInstallEvent();
    update({ open: true, instructions: true });
  } finally {
    update({ busy: false });
  }
}
