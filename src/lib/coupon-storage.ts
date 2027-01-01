export const CHECKOUT_COUPON_KEY = "gz_checkout_coupon";

const listeners = new Set<() => void>();

function emitCheckoutCoupon() {
  for (const listener of listeners) listener();
}

export function subscribeCheckoutCoupon(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function readCheckoutCoupon(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const v = sessionStorage.getItem(CHECKOUT_COUPON_KEY);
    return v ? v.trim().toUpperCase() : null;
  } catch {
    return null;
  }
}

export function writeCheckoutCoupon(code: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (code) sessionStorage.setItem(CHECKOUT_COUPON_KEY, code.trim().toUpperCase());
    else sessionStorage.removeItem(CHECKOUT_COUPON_KEY);
    emitCheckoutCoupon();
  } catch {
    // Ignore private-mode storage failures; checkout still accepts a typed code.
  }
}
