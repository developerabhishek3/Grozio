import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { pick } from "@/lib/i18n";
import { getSettings } from "@/server/settings";
import { getShopsForLocation, getStoreLocation } from "@/server/store";
import { NotificationBell } from "@/components/notification-bell";
import { DownloadAppBanner, DownloadAppButton } from "@/components/install-app";
import { BottomNav, CartButton, FloatingCartBar, LangToggle, LocationPicker } from "@/components/store/client-bits";
import { ordersAreOpen } from "@/lib/order-window";
import { getPublicLaunchOffer } from "@/server/launch-offer";
import { LaunchOfferBanner } from "@/components/store/launch-offer-banner";
import { InstagramLinkedText } from "@/components/store/instagram-linked-text";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [{ t, lang }, user, settings, loc, launchOffer] = await Promise.all([getT(), getCurrentUser(), getSettings(), getStoreLocation(), getPublicLaunchOffer()]);
  const unread = user ? await db.notification.count({ where: { userId: user.id, readAt: null } }) : 0;
  const shops = loc ? await getShopsForLocation() : [];
  const serviceable = loc ? shops.some((s) => s.delivery?.serviceable) : null;
  const brand = pick(lang, settings.brand.name, settings.brand.nameHi);
  const roleHome = user?.role === "ADMIN" ? "/admin" : user?.role === "SUBADMIN" ? "/subadmin" : user?.role === "VENDOR" ? "/vendor" : user?.role === "DELIVERY" ? "/delivery" : null;
  const roleLabel = user?.role === "ADMIN" ? t("admin.panel") : user?.role === "SUBADMIN" ? "Subadmin" : user?.role === "VENDOR" ? t("vendor.portal") : t("rider.portal");
  const brandParts =
    brand === "DwaarTak" ? (["Dwaar", "Tak"] as const) : brand === "द्वार तक" ? (["द्वार", " तक"] as const) : ([brand.slice(0, Math.ceil(brand.length / 2)), brand.slice(Math.ceil(brand.length / 2))] as const);
  const accountHref = user ? "/account" : "/login";
  const accountLabel = user ? (user.name ?? t("common.account")) : t("common.login");

  return (
    <div className="flex min-h-screen flex-col pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-0">
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 px-3 py-2 [grid-template-areas:'brand_loc_cart'_'tools_tools_tools'_'find_find_find'] md:gap-x-3 lg:grid-cols-[auto_minmax(0,12rem)_minmax(0,1fr)_auto] lg:px-4 lg:[grid-template-areas:'brand_loc_tools_cart'_'find_find_find_find'] xl:grid-cols-[auto_minmax(8rem,13rem)_minmax(12rem,1fr)_auto_auto] xl:[grid-template-areas:'brand_loc_find_tools_cart']">
          <Link href="/" className="inline-flex h-11 shrink-0 items-center text-xl font-black tracking-tight [grid-area:brand] md:text-2xl">
            <span className="text-brand-yellow-dark">{brandParts[0]}</span>
            <span className="text-brand-green">{brandParts[1]}</span>
          </Link>
          <div className="min-w-0 [grid-area:loc]">
            <LocationPicker current={loc?.label ?? null} serviceable={serviceable} />
          </div>
          <form action="/search" className="min-w-0 [grid-area:find]" role="search">
            <input name="q" placeholder={t("home.searchPlaceholder")} className="h-11 w-full min-w-0 rounded-lg border border-gray-200 bg-gray-50 px-3 text-base outline-none focus:border-brand-green md:px-4 md:text-sm" aria-label={t("common.search")} />
          </form>
          <div className="flex min-w-0 flex-wrap items-center gap-2 [grid-area:tools] lg:justify-end">
            <DownloadAppButton className="hidden lg:inline-flex" />
            <LangToggle />
            {user && <NotificationBell initialUnread={unread} />}
            {roleHome ? (
              <div className="flex min-w-0 items-center gap-2 max-md:basis-full lg:max-w-[16rem]">
                <Link href={roleHome} className="inline-flex h-11 shrink-0 items-center rounded-lg bg-gray-900 px-2.5 text-xs font-bold text-white lg:px-3" title={roleLabel}>
                  {roleLabel}
                </Link>
                <Link href={accountHref} className="inline-flex h-11 min-w-0 flex-1 items-center truncate text-sm font-semibold lg:max-w-[9rem] lg:flex-none" title={user?.name ?? undefined}>
                  {accountLabel}
                </Link>
              </div>
            ) : (
              <Link href={accountHref} className="ml-auto inline-flex h-11 min-w-0 max-w-[46%] items-center truncate text-sm font-semibold lg:ml-0 lg:max-w-[9rem]" title={user?.name ?? undefined}>
                {accountLabel}
              </Link>
            )}
          </div>
          <div className="justify-self-end [grid-area:cart]">
            <CartButton />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 md:px-4">
        <DownloadAppBanner />
        {!ordersAreOpen() && (
          <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm font-semibold text-amber-950">
            <InstagramLinkedText text={t("checkout.ordersPausedBanner")} />
          </div>
        )}
        {launchOffer.state === "live" && (
          <div className="mb-3">
            <LaunchOfferBanner state={launchOffer.state} />
          </div>
        )}
        {children}
      </main>

      <footer className="mt-8 border-t border-gray-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-sm md:grid-cols-4">
          <div>
            <div className="text-lg font-black">{brand}</div>
            <p className="mt-1 text-gray-600">{pick(lang, settings.brand.tagline, settings.brand.taglineHi)}</p>
          </div>
          <nav className="flex flex-col gap-1.5">
            <Link href="/about" className="inline-flex min-h-11 items-center">{t("page.about")}</Link>
            <Link href="/contact" className="inline-flex min-h-11 items-center">{t("page.contact")}</Link>
            <Link href="/faq" className="inline-flex min-h-11 items-center">{t("page.faq")}</Link>
          </nav>
          <nav className="flex flex-col gap-1.5">
            <Link href="/terms" className="inline-flex min-h-11 items-center">{t("page.terms")}</Link>
            <Link href="/privacy" className="inline-flex min-h-11 items-center">{t("page.privacy")}</Link>
            <Link href="/refund-policy" className="inline-flex min-h-11 items-center">{t("page.refund")}</Link>
            <Link href="/credits" className="inline-flex min-h-11 items-center">{t("page.credits")}</Link>
          </nav>
          <nav className="flex flex-col gap-1.5">
            <Link href="/vendor/register" className="font-semibold text-brand-green">
              {t("nav.sellWithUs")} →
            </Link>
            <Link href="/delivery/register" className="font-semibold text-brand-green">
              {t("nav.deliverWithUs")} →
            </Link>
          </nav>
        </div>
      </footer>
      <FloatingCartBar />
      <BottomNav loggedIn={Boolean(user)} />
    </div>
  );
}
