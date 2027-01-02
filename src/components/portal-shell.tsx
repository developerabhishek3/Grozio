"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { NotificationBell } from "./notification-bell";
import { LangToggle, LogoutButton } from "./store/client-bits";
import { useI18n } from "./providers";
import { HScroll } from "./h-scroll";
import { OrderAlerts } from "./order-alerts";
import { DownloadAppBanner, DownloadAppButton } from "./install-app";
import { cn } from "./ui";

export type NavItem = { href: string; label: string; icon: string; badge?: number };

export function PortalShell({ title, nav, headerExtra, orderAlerts = false, children }: { title: string; nav: NavItem[]; headerExtra?: ReactNode; orderAlerts?: boolean; children: ReactNode }) {
  const path = usePathname();
  const root = nav[0]?.href;
  const active = (href: string) => (href === root ? path === href : path === href || path.startsWith(`${href}/`));
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-40 border-b bg-white">
        <div className="mx-auto flex max-w-7xl items-start gap-2 px-3 py-2">
          <Link href="/" className="inline-flex h-11 shrink-0 items-center text-lg font-black">
            <span className="text-brand-yellow-dark">Dwaar</span>
            <span className="text-brand-green">Tak</span>
          </Link>
          <span className="hidden h-11 max-w-[10rem] items-center truncate rounded bg-gray-900 px-2 text-xs font-bold text-white sm:inline-flex">{title}</span>
          <div className="ml-auto flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 lg:flex-nowrap">
            <div className="flex min-w-0 flex-wrap items-center gap-2 empty:hidden max-md:order-last max-md:w-full max-md:justify-start">
              {headerExtra}
              {!orderAlerts && <EnableAlerts />}
            </div>
            <NotificationBell />
            <DownloadAppButton className="hidden lg:inline-flex" />
            <LangToggle />
            <LogoutButton className="whitespace-nowrap px-1" />
          </div>
        </div>
        <HScroll className="mx-auto flex max-w-7xl gap-1 px-2 pb-1 md:hidden">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className={cn("inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3 text-sm", active(n.href) ? "bg-brand-green text-white" : "text-gray-700")}>
              {n.icon} {n.label}
              {!!n.badge && <span className="ml-1 rounded-full bg-red-600 px-1.5 text-xs text-white">{n.badge}</span>}
            </Link>
          ))}
        </HScroll>
      </header>
      <div className="mx-auto flex max-w-7xl gap-4 px-3 py-4">
        <aside className="hidden w-52 shrink-0 md:block">
          <nav className="sticky top-16 space-y-0.5">
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={cn("flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium", active(n.href) ? "bg-green-50 text-brand-green" : "text-gray-700 hover:bg-gray-100")}
              >
                <span aria-hidden>{n.icon}</span>
                <span className="flex-1">{n.label}</span>
                {!!n.badge && <span className="rounded-full bg-red-600 px-1.5 text-xs text-white">{n.badge}</span>}
              </Link>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1">
          {orderAlerts && <OrderAlerts />}
          <div className="lg:hidden"><DownloadAppBanner /></div>
          {children}
        </main>
      </div>
    </div>
  );
}

/** Browser notifications + audio need a user gesture before they can fire on new orders. */
function EnableAlerts() {
  const { t } = useI18n();
  const [state, setState] = useState<"unknown" | "granted" | "default" | "denied" | "unsupported">("unknown");
  useEffect(() => {
    const id = setTimeout(() => setState("Notification" in window ? (Notification.permission as "granted" | "default" | "denied") : "unsupported"), 0);
    return () => clearTimeout(id);
  }, []);
  if (state !== "default") return null;
  return (
    <button
      onClick={async () => {
        try {
          const ctx = new AudioContext();
          await ctx.resume();
        } catch {}
        setState((await Notification.requestPermission()) as "granted" | "default" | "denied");
      }}
          className="inline-flex h-11 items-center whitespace-nowrap rounded-lg bg-brand-yellow px-2.5 text-xs font-semibold"
    >
      🔔 {t("vendor.enableNotifications")}
    </button>
  );
}
