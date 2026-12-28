let active = false;

/** True when this device gets pushes, so the open page must not show the same notification twice. */
export function pushActive() {
  return active;
}

export function pushSupported() {
  return window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function toBytes(base64url: string) {
  const raw = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function sameKey(current: ArrayBuffer | null, key: Uint8Array) {
  if (!current) return true;
  const bytes = new Uint8Array(current);
  return bytes.length === key.length && bytes.every((b, i) => b === key[i]);
}

const SAVED_KEY = "dt-push-endpoint";

function savedEndpoint() {
  try {
    return localStorage.getItem(SAVED_KEY);
  } catch {
    return null;
  }
}

async function register(test: boolean) {
  const res = await fetch("/api/push");
  if (!res.ok) throw new Error("push key unavailable");
  const key = toBytes(((await res.json()) as { publicKey: string }).publicKey);
  const registration = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }));
  await navigator.serviceWorker.ready;

  for (let attempt = 1; ; attempt++) {
    let subscription = await registration.pushManager.getSubscription();
    if (subscription && (attempt > 1 || !sameKey(subscription.options.applicationServerKey, key))) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });

    const res = await fetch("/api/push", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ subscription: subscription.toJSON(), test }),
    });
    if (!res.ok) throw new Error("push subscription not saved");
    const result = (await res.json()) as { created: boolean; sent?: boolean };
    // The server forgets a device only when the push service reports its address as dead, so get a new one.
    const dead = (result.created && savedEndpoint() === subscription.endpoint) || (test && !result.sent);
    if (!dead) {
      try {
        localStorage.setItem(SAVED_KEY, subscription.endpoint);
      } catch {
        // Alerts still work without this; only automatic renewal is skipped.
      }
      active = true;
      return;
    }
    active = false;
    if (attempt === 2) throw new Error("push service rejected this device");
  }
}

let current: Promise<void> | null = null;

/**
 * Registers this device for pushes. Notification permission must already be granted.
 * Runs one at a time: the first call can take half a minute on a new browser, and a second
 * parallel call would leave the server with an address that the browser then replaces.
 */
export function subscribeToPush(test = false): Promise<void> {
  if (current && !test) return current;
  const run: Promise<void> = (current ?? Promise.resolve())
    .catch(() => {})
    .then(() => register(test))
    .finally(() => {
      if (current === run) current = null;
    });
  current = run;
  return run;
}

/** Removes an order's notification from the device once that order is open. */
export async function clearOrderNotification(orderId: string) {
  const registration = await navigator.serviceWorker?.getRegistration();
  (await registration?.getNotifications({ tag: orderId }))?.forEach((n) => n.close());
}
