import { INSTALL_PARAM, detectDevice, externalBrowserUrl } from "./device";

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void> | void;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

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

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function dismissInstallPrompt() {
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
    event: window.__dtInstallPrompt ?? null,
  };

  const url = new URL(window.location.href);
  if (url.searchParams.has(INSTALL_PARAM)) {
    // Arrived from the download button in another app, so continue with the install step.
    const device = detectDevice(navigator.userAgent, navigator.maxTouchPoints);
    if (!standalone) state = { ...state, open: true, instructions: device.ios || device.inApp };
    // Remove the marker so a refresh or a shared link does not open the dialog again.
    setTimeout(() => {
      const now = new URL(window.location.href);
      if (!now.searchParams.has(INSTALL_PARAM)) return;
      now.searchParams.delete(INSTALL_PARAM);
      window.history.replaceState(window.history.state, "", now);
    }, 1500);
  }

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

/** Leaves an in-app browser for Chrome or Safari. Shows the manual steps if the app does not allow it. */
export function openInBrowser() {
  const target = externalBrowserUrl(window.location.href, detectDevice(navigator.userAgent, navigator.maxTouchPoints));
  if (target) window.location.href = target;
  setTimeout(
    () => {
      if (document.visibilityState === "visible") update({ open: true, instructions: true });
    },
    target ? 1800 : 0,
  );
}

/** Chrome announces that the app can be installed a moment after the page loads. */
function waitForInstallEvent() {
  if (!("onbeforeinstallprompt" in window)) return Promise.resolve(null);
  return new Promise<BeforeInstallPromptEvent | null>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      listeners.delete(check);
      resolve(state.event);
    };
    const check = () => {
      if (state.event) done();
    };
    // Chrome accepts the click for five seconds, so stop well before that.
    const timer = setTimeout(done, 3000);
    listeners.add(check);
  });
}

/** Must be called directly from a click so the browser retains the user gesture. */
export async function installApp() {
  initialize();
  if (state.busy) return;
  if (detectDevice(navigator.userAgent, navigator.maxTouchPoints).inApp) {
    openInBrowser();
    return;
  }
  let event = state.event ?? window.__dtInstallPrompt ?? null;
  if (!event) {
    update({ busy: true });
    event = await waitForInstallEvent();
    update({ busy: false });
  }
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
