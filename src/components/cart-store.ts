"use client";

import { useSyncExternalStore } from "react";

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
    cache = JSON.parse(localStorage.getItem(KEY) ?? "{}") as CartState;
  } catch {
    cache = {};
  }
  return cache!;
}

function write(next: CartState) {
  cache = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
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
  const s = structuredClone(read());
  const sc = s[shop.shopId] ?? { ...shop, lines: {} };
  if (qty <= 0) delete sc.lines[line.variantId];
  else sc.lines[line.variantId] = { ...line, qty: Math.min(qty, 20) };
  if (Object.keys(sc.lines).length === 0) delete s[shop.shopId];
  else s[shop.shopId] = sc;
  write(s);
}

export function updateLineQty(shopId: string, variantId: string, qty: number) {
  const s = structuredClone(read());
  const sc = s[shopId];
  if (!sc?.lines[variantId]) return;
  if (qty <= 0) delete sc.lines[variantId];
  else sc.lines[variantId].qty = Math.min(qty, 20);
  if (Object.keys(sc.lines).length === 0) delete s[shopId];
  write(s);
}

export function clearShop(shopId: string) {
  const s = structuredClone(read());
  delete s[shopId];
  write(s);
}

export function cartCount(c: CartState) {
  return Object.values(c).reduce((n, sc) => n + Object.values(sc.lines).reduce((m, l) => m + l.qty, 0), 0);
}
