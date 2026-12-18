"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useI18n, useToast } from "@/components/providers";
import { cartCount, setQty, useCart, type CartLine, type ShopCart } from "@/components/cart-store";
import { setLocationCookie } from "@/lib/location";
import { formatPaise } from "@/lib/money";
import { cn } from "@/components/ui";

export function LangToggle({ className }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  return (
    <button type="button" onClick={() => setLang(lang === "en" ? "hi" : "en")} className={cn("rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs font-semibold", className)} aria-label="Switch language">
      {lang === "en" ? "हिंदी" : "English"}
      <span className="sr-only">{t("common.language")}</span>
    </button>
  );
}

export function LogoutButton({ className }: { className?: string }) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <button
      type="button"
      className={cn("text-sm font-semibold text-red-600", className)}
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        router.push("/");
        router.refresh();
      }}
    >
      {t("common.logout")}
    </button>
  );
}

export function CartButton() {
  const cart = useCart();
  const { t } = useI18n();
  const n = cartCount(cart);
  const total = Object.values(cart).reduce((s, sc) => s + Object.values(sc.lines).reduce((m, l) => m + l.qty * l.pricePaise, 0), 0);
  return (
    <Link href="/cart" className="hidden h-11 items-center gap-2 rounded-lg bg-brand-green px-3 text-sm font-bold text-white md:inline-flex">
      <span aria-hidden>🛒</span>
      {n > 0 ? (
        <span className="leading-tight">
          {n} {n === 1 ? t("common.item") : t("common.items")}
          <br />
          {formatPaise(total)}
        </span>
      ) : (
        t("nav.cart")
      )}
    </Link>
  );
}

export function FloatingCartBar() {
  const cart = useCart();
  const { t } = useI18n();
  const path = usePathname();
  const n = cartCount(cart);
  if (n === 0 || path.startsWith("/cart") || path.startsWith("/checkout")) return null;
  const total = Object.values(cart).reduce((s, sc) => s + Object.values(sc.lines).reduce((m, l) => m + l.qty * l.pricePaise, 0), 0);
  return (
    <Link href="/cart" className="fixed inset-x-3 bottom-[4.5rem] z-40 flex items-center justify-between rounded-xl bg-brand-green px-4 py-3 text-white shadow-lg md:hidden">
      <span className="text-sm font-semibold">
        {n} {n === 1 ? t("common.item") : t("common.items")} · {formatPaise(total)}
      </span>
      <span className="font-bold">{t("nav.cart")} →</span>
    </Link>
  );
}

export function BottomNav({ loggedIn }: { loggedIn: boolean }) {
  const { t } = useI18n();
  const path = usePathname();
  const cart = useCart();
  const n = cartCount(cart);
  const items = [
    { href: "/", icon: "🏠", label: t("common.home") },
    { href: "/food", icon: "🍽️", label: t("nav.food") },
    { href: "/orders", icon: "📦", label: t("nav.orders") },
    { href: "/cart", icon: "🛒", label: t("nav.cart"), badge: n },
    { href: loggedIn ? "/account" : "/login", icon: "👤", label: t("common.account") },
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Main">
      {items.map((i) => {
        const active = i.href === "/" ? path === "/" : path.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} className={cn("relative flex flex-col items-center py-2 text-[11px] font-medium", active ? "text-brand-green" : "text-gray-600")}>
            <span className="text-lg" aria-hidden>
              {i.icon}
            </span>
            {i.label}
            {i.badge ? <span className="absolute right-[22%] top-1 rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">{i.badge}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

export type ZoneOption = { id: string; name: string; nameHi: string | null; lat: number; lng: number };
export type AddressOption = { id: string; label: string; text: string; lat: number; lng: number };

export function LocationPicker({ current, zones, addresses, serviceable }: { current: string | null; zones: ZoneOption[]; addresses: AddressOption[]; serviceable: boolean | null }) {
  const { t, pick } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(!current);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const choose = (lat: number, lng: number, label: string) => {
    setLocationCookie({ lat, lng, label });
    setOpen(false);
    router.refresh();
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="min-w-0 text-left">
        <div className="text-[11px] font-bold uppercase text-gray-500">{t("loc.deliverTo")}</div>
        <div className="flex items-center gap-1 truncate text-sm font-semibold">
          <span className="truncate">{current ?? t("loc.select")}</span> <span aria-hidden>▾</span>
        </div>
        {serviceable === false && <div className="text-[11px] font-semibold text-red-600">{t("loc.notServiceable")}</div>}
      </button>
      {open && (
        <div className="fixed inset-0 z-[900] flex items-end justify-center bg-black/40 md:items-center" role="dialog" aria-modal onClick={() => current && setOpen(false)}>
          <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 md:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">{t("loc.select")}</h2>
              {current && (
                <button onClick={() => setOpen(false)} aria-label={t("common.close")} className="text-xl">
                  ✕
                </button>
              )}
            </div>
            <button
              type="button"
              disabled={busy}
              className="w-full rounded-lg border border-brand-green px-4 py-3 text-left font-semibold text-brand-green"
              onClick={() => {
                if (!navigator.geolocation) return setErr(t("loc.denied"));
                setBusy(true);
                navigator.geolocation.getCurrentPosition(
                  (p) => {
                    setBusy(false);
                    choose(p.coords.latitude, p.coords.longitude, `📍 ${t("loc.current")}`);
                  },
                  () => {
                    setBusy(false);
                    setErr(t("loc.denied"));
                  },
                  { enableHighAccuracy: true, timeout: 15000 },
                );
              }}
            >
              📍 {busy ? t("loc.detecting") : t("loc.useCurrent")}
            </button>
            {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
            {addresses.length > 0 && (
              <div className="mt-4">
                <div className="mb-2 text-xs font-bold uppercase text-gray-500">{t("account.addresses")}</div>
                {addresses.map((a) => (
                  <button key={a.id} className="block w-full border-b py-2 text-left text-sm" onClick={() => choose(a.lat, a.lng, a.label)}>
                    <span className="font-semibold">{a.label}</span> <span className="text-gray-600">· {a.text}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="mt-4">
              <div className="mb-2 text-xs font-bold uppercase text-gray-500">{t("loc.chooseArea")}</div>
              <div className="grid grid-cols-2 gap-2">
                {zones.map((z) => (
                  <button key={z.id} className="rounded-lg border border-gray-200 px-3 py-2 text-left text-sm font-medium hover:border-brand-green" onClick={() => choose(z.lat, z.lng, `${pick(z.name, z.nameHi)}, Niwari`)}>
                    {pick(z.name, z.nameHi)}
                  </button>
                ))}
              </div>
              {zones.length === 0 && <p className="text-sm text-gray-600">{t("home.noShops")}</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export type ShopRef = Omit<ShopCart, "lines">;
export type VariantRef = Omit<CartLine, "qty"> & { stock: number };

export function AddToCart({
  shop,
  variant,
  disabled,
  disabledLabel,
  size = "sm",
}: {
  shop: ShopRef;
  variant: VariantRef;
  disabled?: boolean;
  /** When shop is closed / out of range — avoid labeling as “out of stock”. */
  disabledLabel?: string;
  size?: "sm" | "lg";
}) {
  const cart = useCart();
  const { t } = useI18n();
  const toast = useToast();
  const qty = cart[shop.shopId]?.lines[variant.variantId]?.qty ?? 0;
  const h = size === "lg" ? "h-11 min-w-28 text-base" : "h-8 min-w-[4.5rem] text-sm";
  if (variant.stock <= 0) {
    return <span className={cn("inline-flex items-center justify-center rounded-lg bg-gray-100 px-2 font-semibold text-gray-500", h)}>{t("product.outOfStock")}</span>;
  }
  if (disabled) {
    return (
      <span className={cn("inline-flex items-center justify-center rounded-lg bg-gray-100 px-2 font-semibold text-gray-500", h)}>
        {disabledLabel ?? t("shop.closedNow")}
      </span>
    );
  }
  const { stock: _s, ...line } = variant;
  void _s;
  if (qty === 0) {
    return (
      <button type="button" className={cn("rounded-lg border border-brand-green bg-green-50 px-3 font-bold text-brand-green hover:bg-green-100", h)} onClick={() => setQty(shop, line, 1)}>
        {t("product.add")}
      </button>
    );
  }
  return (
    <div className={cn("inline-flex items-center justify-between rounded-lg bg-brand-green font-bold text-white", h)}>
      <button type="button" className="h-full px-2.5" aria-label="Decrease" onClick={() => setQty(shop, line, qty - 1)}>
        −
      </button>
      <span aria-live="polite">{qty}</span>
      <button
        type="button"
        className="h-full px-2.5"
        aria-label="Increase"
        onClick={() => {
          if (qty + 1 > variant.stock) return toast({ title: t("product.onlyLeft", { n: variant.stock }), tone: "error" });
          setQty(shop, line, qty + 1);
        }}
      >
        +
      </button>
    </div>
  );
}
