"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useI18n, useToast } from "@/components/providers";
import { cartCount, setQty, useCart, type CartLine, type ShopCart } from "@/components/cart-store";
import { needsPlaceRefresh, readLocationCookie, resolveCurrentPlace, setLocationCookie, type SavedLocation } from "@/lib/location";
import { BrowserLocationError, isInAppBrowser, isIOSChrome, readBrowserLocation, readGeolocationPermission, watchGeolocationPermission, type BrowserLocationFail } from "@/lib/browser-location";
import { detectDevice, externalBrowserUrl } from "@/lib/device";
import { formatPaise } from "@/lib/money";
import { cn } from "@/components/ui";
import { getInstallPrompt, getServerInstallPrompt, subscribeInstallPrompt } from "@/lib/install-prompt";

export function LangToggle({ className }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  return (
    <button type="button" onClick={() => setLang(lang === "en" ? "hi" : "en")} className={cn("inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-gray-300 bg-white px-2.5 text-xs font-semibold", className)} aria-label="Switch language">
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
    <Link href="/cart" className="hidden h-11 shrink-0 items-center gap-1.5 rounded-lg bg-brand-green px-2.5 text-sm font-bold text-white md:inline-flex xl:gap-2 xl:px-3">
      <span aria-hidden>🛒</span>
      {n > 0 ? (
        <>
          <span className="whitespace-nowrap leading-tight xl:hidden">
            {n} · {formatPaise(total)}
          </span>
          <span className="hidden leading-tight xl:inline">
            {n} {n === 1 ? t("common.item") : t("common.items")}
            <br />
            {formatPaise(total)}
          </span>
        </>
      ) : (
        <span className="whitespace-nowrap">{t("nav.cart")}</span>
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
    <Link href="/cart" className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex items-center justify-between rounded-xl bg-brand-green px-4 py-3 text-white shadow-lg md:hidden">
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
    { href: "/categories", icon: "🗂️", label: t("nav.categories") },
    { href: "/food", icon: "🍽️", label: t("nav.food") },
    { href: "/orders", icon: "📦", label: t("nav.orders") },
    { href: "/cart", icon: "🛒", label: t("nav.cart"), badge: n },
    { href: loggedIn ? "/account" : "/login", icon: "👤", label: t("common.account") },
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Main">
      {items.map((i) => {
        const active = i.href === "/" ? path === "/" : path.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} className={cn("relative flex min-h-14 min-w-0 flex-col items-center justify-center px-0 py-2 text-center text-[9px] font-medium leading-tight min-[360px]:px-0.5 min-[360px]:text-[10px]", active ? "text-brand-green" : "text-gray-600")}>
            <span className="text-lg" aria-hidden>
              {i.icon}
            </span>
            <span className="max-w-full truncate">{i.label}</span>
            {i.badge ? <span className="absolute right-[12%] top-1 rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">{i.badge}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function LocationPicker({ current, serviceable }: { current: string | null; serviceable: boolean | null }) {
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const [pickerOpen, setPickerOpen] = useState(!current);
  const [manualOpen, setManualOpen] = useState(false);
  const [previousPath, setPreviousPath] = useState(pathname);
  if (previousPath !== pathname) {
    setPreviousPath(pathname);
    setManualOpen(false);
  }
  const setOpen = (value: boolean) => {
    setPickerOpen(value);
    setManualOpen(value && pathname === "/login");
  };
  const installPrompt = useSyncExternalStore(subscribeInstallPrompt, getInstallPrompt, getServerInstallPrompt);
  // Allow users to complete login before choosing a location. Install help opens only from Download app.
  const open = pickerOpen && !installPrompt.open && (pathname !== "/login" || manualOpen);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fail, setFail] = useState<BrowserLocationFail | null>(null);
  const [found, setFound] = useState<SavedLocation | null>(null);
  const autoTried = useRef(false);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const choose = (loc: SavedLocation) => {
    setLocationCookie(loc);
    setFound(null);
    setOpen(false);
    router.refresh();
  };

  const failMessage = (code: BrowserLocationFail) => {
    if (code === "denied" || code === "unsupported") return t("loc.denied");
    if (code === "timeout") return t("loc.timeout");
    return t("loc.unavailable");
  };

  const detectLocation = (fromUser: boolean) => {
    // Start GPS before any React state update so iPhone Chrome keeps the tap as a user gesture.
    const pending = readBrowserLocation();
    setBusy(true);
    setErr(null);
    setFail(null);
    void pending
      .then((p) => resolveCurrentPlace(p.coords.latitude, p.coords.longitude, t("loc.current")))
      .then((loc) => {
        setBusy(false);
        choose(loc);
      })
      .catch((e: unknown) => {
        const code = e instanceof BrowserLocationError ? e.code : "unavailable";
        setBusy(false);
        setFail(code);
        setErr(failMessage(code));
        if (!fromUser) setPickerOpen(true);
      });
  };

  useEffect(() => {
    if (current || autoTried.current || pathname === "/login") return;
    autoTried.current = true;
    // Ask only after a tap unless this browser already allowed location.
    // A silent first request is treated as denied on iPhone and Google in-app browsers.
    void readGeolocationPermission().then((state) => {
      // iPhone Chrome can treat a silent request as a permanent site denial.
      if (state === "granted" && !isIOSChrome()) detectLocation(false);
      else setPickerOpen(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, pathname]);

  useEffect(() => {
    if (current) return;
    return watchGeolocationPermission((state) => {
      if (state === "granted") detectLocation(true);
    });
    // Retry automatically after the customer allows location in browser settings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  useEffect(() => {
    const saved = readLocationCookie();
    if (!needsPlaceRefresh(saved)) return;
    let cancelled = false;
    void resolveCurrentPlace(saved!.lat, saved!.lng, saved!.label || t("loc.current")).then((next) => {
      if (cancelled || (!next.formatted && !next.nearby && !next.road)) return;
      setLocationCookie(next);
      router.refresh();
    });
    return () => {
      cancelled = true;
    };
  }, [current, router, t]);

  const modal = open ? (
        <div className="fixed inset-0 z-[900] flex items-end justify-center bg-black/40 md:items-center" role="dialog" aria-modal aria-labelledby="loc-select-title" onClick={() => current && setOpen(false)}>
          <div className="max-h-[85vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 id="loc-select-title" className="text-lg font-bold">{fail === "denied" || fail === "unsupported" ? t("loc.enableTitle") : t("loc.select")}</h2>
              {current && (
                <button type="button" onClick={() => setOpen(false)} aria-label={t("common.close")} className="inline-flex min-h-11 min-w-11 items-center justify-center text-xl">
                  ✕
                </button>
              )}
            </div>
            {!current && !found && (
              <p className="mb-3 text-sm text-gray-600">
                {busy ? t("loc.detecting") : fail === "denied" || fail === "unsupported" ? t("loc.enableBody") : t("loc.required")}
              </p>
            )}
            {found ? (
              <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm">
                <div className="text-xs font-bold uppercase text-gray-500">{t("loc.found")}</div>
                <div className="mt-1 font-semibold text-gray-900">{found.label}</div>
                <p className="mt-1 text-gray-700">{found.formatted || [found.nearby, found.road, found.locality, found.city, found.pinCode].filter(Boolean).join(", ")}</p>
                {found.nearby ? <p className="mt-1 text-gray-600">{t("loc.nearby")}: {found.nearby}</p> : null}
                <p className="mt-2 text-[11px] text-gray-500">{t("loc.osmCredit")}</p>
                <button type="button" className="mt-3 min-h-12 w-full rounded-lg bg-brand-green px-4 py-3 font-semibold text-white" onClick={() => choose(found)}>
                  {t("loc.useThis")}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                className="min-h-12 w-full rounded-lg border border-brand-green bg-green-50 px-4 py-3 text-left font-semibold text-brand-green disabled:opacity-60"
                onClick={() => detectLocation(true)}
              >
                📍 {busy ? t("loc.lookingUp") : fail === "denied" || fail === "unsupported" ? t("loc.enableCta") : t("loc.useCurrent")}
              </button>
            )}
            {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
            {fail === "denied" || fail === "unsupported" ? (
              <p className="mt-2 text-sm text-gray-600">{isIOSChrome() ? t("loc.iosChromeHelp") : isInAppBrowser() ? t("loc.inAppHelp") : t("loc.deniedHelp")}</p>
            ) : null}
            {(fail === "denied" || fail === "unsupported") && isIOSChrome() ? (
              <a
                href={typeof window === "undefined" ? "https://dwaartak.in" : externalBrowserUrl(window.location.href, detectDevice(navigator.userAgent, navigator.maxTouchPoints)) ?? "https://dwaartak.in"}
                className="mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-brand-green px-4 py-3 font-semibold text-white"
              >
                {t("loc.openSafari")}
              </a>
            ) : null}
          </div>
        </div>
  ) : null;

  return (
    <>
      <button type="button" onClick={() => { setManualOpen(true); setOpen(true); }} className="min-h-11 w-full min-w-0 max-w-full text-left">
        <div className="text-[11px] font-bold uppercase text-gray-500">{t("loc.deliverTo")}</div>
        <div className="flex items-center gap-1 truncate text-sm font-semibold">
          <span className="truncate">{current ?? t("loc.select")}</span> <span aria-hidden>▾</span>
        </div>
        {serviceable === false && <div className="text-[11px] font-semibold text-red-600">{t("loc.notServiceable")}</div>}
      </button>
      {mounted && modal ? createPortal(modal, document.body) : modal}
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
  const h = size === "lg" ? "h-11 min-w-28 text-base" : "h-11 min-w-[4.75rem] text-sm";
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
      <button type="button" className="h-full min-w-11 px-2.5" aria-label="Decrease" onClick={() => setQty(shop, line, qty - 1)}>
        −
      </button>
      <span aria-live="polite">{qty}</span>
      <button
        type="button"
        className="h-full min-w-11 px-2.5"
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
