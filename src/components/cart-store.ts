"use client";

import { useSyncExternalStore } from "react";
import { isRemovedShop } from "@/lib/removed-shops";

export type CartLine = {
  variantId: string;
  productId: string;
  name: string;
  nameHi?: string | null;
  label: string;
  pricePaise: number;
  mrpPaise?: number | null;
  imageUrl?: string | null;
  qty: number;
};
export type ShopCart = { shopId: string; shopName: string; shopNameHi?: string | null; shopSlug: string; lines: Record<string, CartLine> };
export type CartState = Record<string, ShopCart>;

const KEY = "gz_cart_v1";
const listeners = new Set<() => void>();
let cache: CartState | null = null;
const EMPTY: CartState = {};

function read(): CartState {
  if (typeof window === "undefined") return EMPTY;
  if (cache) return cache;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    cache = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as CartState) : {};
    const removed = Object.entries(cache).filter(([, shop]) => shop && isRemovedShop(shop.shopSlug));
    if (removed.length) {
      cache = Object.fromEntries(Object.entries(cache).filter(([, shop]) => !shop || !isRemovedShop(shop.shopSlug)));
      try {
        localStorage.setItem(KEY, JSON.stringify(cache));
      } catch {
        // The filtered cart remains available in memory.
      }
    }
  } catch {
    cache = {};
  }
  return cache!;
}

function write(next: CartState) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Keep the cart in memory when Safari blocks storage or the quota is full.
  }
  listeners.forEach((l) => l());
}

function cloneCart(): CartState {
  const cart = read();
  return typeof structuredClone === "function" ? structuredClone(cart) : (JSON.parse(JSON.stringify(cart)) as CartState);
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) {
      cache = null;
      listeners.forEach((l) => l());
    }
  });
}

export function useCart() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => EMPTY,
  );
}

export function setQty(shop: Omit<ShopCart, "lines">, line: Omit<CartLine, "qty">, qty: number) {
  const s = cloneCart();
  const sc = s[shop.shopId] ?? { ...shop, lines: {} };
  if (qty <= 0) delete sc.lines[line.variantId];
  else sc.lines[line.variantId] = { ...line, qty: Math.min(qty, 20) };
  if (Object.keys(sc.lines).length === 0) delete s[shop.shopId];
  else s[shop.shopId] = sc;
  write(s);
}

export function updateLineQty(shopId: string, variantId: string, qty: number) {
  const s = cloneCart();
  const sc = s[shopId];
  if (!sc?.lines[variantId]) return;
  if (qty <= 0) delete sc.lines[variantId];
  else sc.lines[variantId].qty = Math.min(qty, 20);
  if (Object.keys(sc.lines).length === 0) delete s[shopId];
  write(s);
}

export function clearShop(shopId: string) {
  const s = cloneCart();
  delete s[shopId];
  write(s);
}

export function cartCount(c: CartState) {
  return Object.values(c).reduce((n, sc) => n + Object.values(sc.lines).reduce((m, l) => m + l.qty, 0), 0);
}
