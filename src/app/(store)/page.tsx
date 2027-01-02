import Link from "next/link";
import { pageMetadata, SITE_DESCRIPTION, SITE_TITLE } from "@/lib/seo";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth/session";
import { FOOD_TYPES } from "@/server/shop-availability";
import { homeEmptyKind } from "@/lib/home-empty";
import { getShopsForLocation, getStoreLocation } from "@/server/store";
import { MENU_HIDDEN_CATEGORY_SLUGS, pickEverydayStaples } from "@/lib/catalogue";
import { isRetiredCustomerCoupon, isRetiredPromoBanner } from "@/lib/retired-promos";
import { PLATFORM_OWN_STOCK_CATEGORY_SLUGS, PLATFORM_SHOP_SLUG } from "@/lib/platform-stock";
import { ProductCard, ShopCard } from "@/components/store/cards";
import { HScroll } from "@/components/h-scroll";
import { ChopatiSection } from "@/components/store/chopati-section";
import { EmptyState } from "@/components/ui";

export function generateMetadata() {
  return pageMetadata({ title: SITE_TITLE, description: SITE_DESCRIPTION, path: "/", absoluteTitle: true });
}

export default async function HomePage() {
  const [{ t, lang }, user, loc] = await Promise.all([getT(), getCurrentUser(), getStoreLocation()]);
  const shops = await getShopsForLocation();
  const live = shops.filter((s) => s.gate.orderable && (s.delivery?.serviceable ?? true));
  const emptyKind = homeEmptyKind(!!loc, shops);
  const liveIds = live.map((s) => s.id);
  const byClosest = <T extends (typeof shops)[number]>(list: T[]) =>
    [...list].sort((a, b) => {
      const aOk = a.delivery?.serviceable ? 0 : 1;
      const bOk = b.delivery?.serviceable ? 0 : 1;
      if (aOk !== bOk) return aOk - bOk;
      const aKm = a.delivery?.distanceKm ?? Number.POSITIVE_INFINITY;
      const bKm = b.delivery?.distanceKm ?? Number.POSITIVE_INFINITY;
      if (aKm !== bKm) return aKm - bKm;
      const aEta = a.delivery?.serviceable ? a.delivery.etaMinutes : 999;
      const bEta = b.delivery?.serviceable ? b.delivery.etaMinutes : 999;
      return aEta - bEta;
    });
  // Food near you / popular shops: closest deliverable kitchens first.
  const foodShops = byClosest(shops.filter((s) => FOOD_TYPES.includes(s.type))).slice(0, 6);
  const groceryShops = byClosest(shops.filter((s) => !FOOD_TYPES.includes(s.type))).slice(0, 6);
  const now = new Date();

  const platformShop = live.find((s) => s.slug === PLATFORM_SHOP_SLUG);
  const ownStockCatIds = (
    await db.category.findMany({
      where: { slug: { in: [...PLATFORM_OWN_STOCK_CATEGORY_SLUGS] } },
      select: { id: true },
    })
  ).map((c) => c.id);
  // Partner kirana must not surface milk/veg/fruit on home rails — only DwaarTak Fresh.
  const stapleWhere = {
    shopId: { in: liveIds },
    active: true,
    adminDisabled: false,
    category: { active: true },
    requiresPrescription: false,
    imageUrl: { not: null },
    shop: { type: { notIn: FOOD_TYPES } },
    variants: { some: { active: true, stock: { gt: 0 } } },
    ...(ownStockCatIds.length && platformShop
      ? {
          OR: [{ categoryId: { notIn: ownStockCatIds } }, { shopId: platformShop.id }],
        }
      : {}),
  } as const;

  const [categories, bannersRaw, staplePool, coupons, recent] = await Promise.all([
    db.category.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    db.banner.findMany({ where: { active: true, OR: [{ startsAt: null }, { startsAt: { lte: now } }], AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }] }, orderBy: { sortOrder: "asc" } }),
    // Pull a wide grocery pool; home rails rank by everyday-use staples (atta, milk, oil…), not newest seeds.
    db.product.findMany({
      where: stapleWhere,
      include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, shop: true, category: true },
      orderBy: [{ soldCount: "desc" }, { name: "asc" }],
      take: 120,
    }),
    db.coupon.findMany({ where: { active: true, startsAt: { lte: now }, endsAt: { gte: now } }, take: 4 }),
    user
      ? db.orderItem.findMany({
          where: { order: { customerId: user.id, status: "DELIVERED" } },
          orderBy: { order: { createdAt: "desc" } },
          distinct: ["productId"],
          take: 8,
          select: { productId: true },
        })
      : Promise.resolve([]),
  ]);
  const catIcon = Object.fromEntries(categories.map((c) => [c.id, c.icon]));
  const orderAgain = recent.length
    ? await db.product.findMany({
        where: { id: { in: recent.map((r) => r.productId) }, active: true, adminDisabled: false, category: { active: true } },
        include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, shop: true },
      })
    : [];
  const orderableIds = new Set(liveIds);
  const preferred = platformShop ? new Set([platformShop.id]) : undefined;
  const essentialCategories = ["fruits", "vegetables", "dairy-bread"];
  const essentialPool = platformShop
    ? await db.product.findMany({
        where: {
          shopId: platformShop.id,
          active: true,
          adminDisabled: false,
          requiresPrescription: false,
          category: { active: true, slug: { in: essentialCategories } },
          variants: { some: { active: true, stock: { gt: 0 } } },
        },
        include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, shop: true, category: true },
        orderBy: [{ soldCount: "desc" }, { name: "asc" }],
      })
    : [];
  const preferredEssentials = [
    "apple", "banana", "orange", "guava",
    "potato", "onion", "tomato", "carrot",
    "milk (₹60/kg)", "dahi (curd)", "paneer", "bread",
  ];
  const essentialRank = (name: string) => {
    const index = preferredEssentials.indexOf(name.toLowerCase());
    return index < 0 ? preferredEssentials.length : index;
  };
  const essentialGroups = essentialCategories.map((slug) =>
    essentialPool
      .filter((p) => p.category.slug === slug)
      .sort((a, b) => essentialRank(a.name) - essentialRank(b.name) || b.soldCount - a.soldCount || a.name.localeCompare(b.name)),
  );
  const interleavedEssentials: typeof essentialPool = [];
  const longestGroup = Math.max(0, ...essentialGroups.map((group) => group.length));
  for (let i = 0; i < longestGroup; i++) {
    for (const group of essentialGroups) {
      if (group[i]) interleavedEssentials.push(group[i]!);
    }
  }
  const popularUnique = interleavedEssentials.slice(0, 12);
  const recommendedUnique = pickEverydayStaples(
    staplePool,
    6,
    orderableIds,
    new Set(popularUnique.map((p) => p.id)),
    preferred,
  );
  // Home already has Food Corner tiles — hide duplicate /food promo banners.
  const banners = bannersRaw.filter(
    (b) => b.link !== "/food" && !/food corner|खाना कॉर्नर/i.test(`${b.title} ${b.titleHi ?? ""}`) && !isRetiredPromoBanner(b),
  );
  const visibleCoupons = coupons.filter((c) => !isRetiredCustomerCoupon(c.code));

  return (
    <div className="space-y-7">
      <section>
        <h1 className="text-xl font-black tracking-tight md:text-3xl">
          {lang === "hi" ? "द्वार तक — निवाड़ी में घर तक डिलीवरी" : "DwaarTak — Home delivery in Niwari"}
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          {lang === "hi"
            ? "खाना, मिठाई, किराना और रोज़मर्रा का सामान ऑनलाइन ऑर्डर करें।"
            : "Order food, sweets, groceries and daily essentials to your door."}
        </p>
      </section>
      <section className="grid grid-cols-2 gap-3">
        <Link
          href="/food"
          className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-orange-500 to-amber-400 p-4 text-white shadow-sm transition hover:brightness-105"
        >
          <div className="text-3xl" aria-hidden>
            🍽️
          </div>
          <div className="mt-2 text-base font-black leading-tight md:text-lg">{t("food.homeTile")}</div>
          <div className="mt-1 text-[11px] font-medium text-white/90 md:text-xs">{t("food.homeTileHint")}</div>
        </Link>
        <Link
          href="/shops/dwaartak-fresh"
          className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-green to-emerald-600 p-4 text-white shadow-sm transition hover:brightness-105"
        >
          <div className="text-3xl" aria-hidden>
            🛒
          </div>
          <div className="mt-2 text-base font-black leading-tight md:text-lg">{t("food.groceryTile")}</div>
          <div className="mt-1 text-[11px] font-medium text-white/90 md:text-xs">{t("food.groceryTileHint")}</div>
        </Link>
      </section>

      <ChopatiSection shops={shops} lang={lang} t={t} />

      {banners.length > 0 && (
        <section className="grid w-full grid-cols-1 gap-3" aria-label={lang === "hi" ? "प्रचार" : "Promotions"}>
          {banners.map((b) => (
            <Link
              key={b.id}
              href={b.link ?? "/"}
              className="block w-full min-w-0 rounded-2xl p-4 sm:p-5 md:p-6"
              style={{ background: b.bgColor, color: b.bgColor.toLowerCase() === "#f8cb46" ? "#1c1c1c" : "#fff" }}
            >
              <div className="text-lg font-black leading-snug break-words sm:text-xl md:text-2xl">{pick(lang, b.title, b.titleHi)}</div>
              {(b.subtitle || b.subtitleHi) && (
                <div className="mt-1 text-sm font-medium opacity-90 sm:text-base">{pick(lang, b.subtitle ?? "", b.subtitleHi)}</div>
              )}
            </Link>
          ))}
        </section>
      )}

      {emptyKind === "outside" && <EmptyState icon="📍" title={t("loc.notServiceable")}>{t("home.noShops")}</EmptyState>}
      {emptyKind === "closed" && <EmptyState icon="🏪" title={t("home.shopsClosed")}>{t("home.shopsClosedBody")}</EmptyState>}

      {foodShops.length > 0 && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">{t("food.nearby")}</h2>
            <Link href="/food" className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-orange-700">
              {t("common.all")} →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {foodShops.map((s) => (
              <ShopCard key={s.id} shop={s} lang={lang} t={t} />
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-bold">{t("home.shopByCategory")}</h2>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
          {categories.filter((c) => !MENU_HIDDEN_CATEGORY_SLUGS.includes(c.slug)).map((c) => (
            <Link key={c.id} href={`/categories/${c.slug}`} className="flex flex-col items-center rounded-xl bg-white p-2 text-center hover:ring-2 hover:ring-brand-green">
              <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-blue-50 text-3xl" aria-hidden>
                {c.icon}
              </span>
              <span className="mt-1 line-clamp-2 text-[11px] font-semibold leading-tight">{pick(lang, c.name, c.nameHi)}</span>
            </Link>
          ))}
        </div>
      </section>

      {orderAgain.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold">{t("home.orderAgain")}</h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
            {orderAgain.map((p) => (
              <ProductCard key={p.id} product={p} shop={p.shop} lang={lang} t={t} orderable={orderableIds.has(p.shopId)} categoryIcon={catIcon[p.categoryId]} />
            ))}
          </div>
        </section>
      )}

      {visibleCoupons.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold">{t("home.offers")}</h2>
          <HScroll className="flex gap-3">
            {visibleCoupons.map((c) => (
              <Link key={c.id} href="/offers" className="min-w-60 rounded-xl border-2 border-dashed border-brand-green bg-green-50 p-3">
                <div className="font-mono text-sm font-black text-brand-green">{c.code}</div>
                <div className="mt-1 text-sm">{pick(lang, c.description, c.descriptionHi)}</div>
              </Link>
            ))}
          </HScroll>
        </section>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">{t("home.popularShops")}</h2>
          <Link href="/shops" className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-brand-green">
            {t("common.all")} →
          </Link>
        </div>
        {groceryShops.length === 0 ? (
          <EmptyState icon="🏪" title={t("home.noShops")} />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {groceryShops.map((s) => (
              <ShopCard key={s.id} shop={s} lang={lang} t={t} />
            ))}
          </div>
        )}
      </section>

      {popularUnique.length > 0 && (
        <section aria-labelledby="everyday-essentials">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="everyday-essentials" className="text-lg font-bold">{t("home.popularProducts")}</h2>
            <div className="flex flex-wrap gap-2">
              {essentialCategories.map((slug) => {
                const category = categories.find((c) => c.slug === slug);
                return category ? (
                  <Link
                    key={slug}
                    href={`/categories/${slug}`}
                    className="inline-flex min-h-11 items-center rounded-full border border-gray-200 bg-white px-3 text-sm font-semibold text-brand-green hover:border-brand-green"
                  >
                    <span aria-hidden className="mr-1">{category.icon}</span>
                    {pick(lang, category.name, category.nameHi)}
                  </Link>
                ) : null;
              })}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
            {popularUnique.map((p) => (
              <ProductCard key={p.id} product={p} shop={p.shop} lang={lang} t={t} orderable categoryIcon={p.category.icon} />
            ))}
          </div>
        </section>
      )}

      {recommendedUnique.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold">{t("home.recommended")}</h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
            {recommendedUnique.map((p) => (
              <ProductCard key={p.id} product={p} shop={p.shop} lang={lang} t={t} orderable categoryIcon={catIcon[p.categoryId]} />
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl bg-white p-5">
        <h2 className="text-lg font-bold">
          {lang === "hi" ? "द्वार तक के बारे में" : "About DwaarTak"}
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-gray-600">
          {lang === "hi"
            ? "द्वार तक (DwaarTak) निवाड़ी, मध्य प्रदेश में भोजन, मिठाई और किराने की होम डिलीवरी सेवा है। स्थानीय रेस्टोरेंट और मिठाई की दुकानों से ऑर्डर करें, या द्वार तक की अपनी दुकान से किराना और रोज़मर्रा का सामान मँगाएँ।"
            : "DwaarTak is a home delivery service in Niwari, Madhya Pradesh. Order meals and sweets from local restaurants and sweet shops, and buy groceries, fresh produce and daily essentials from DwaarTak's own store."}
        </p>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-brand-green">
          <Link href="/food">{lang === "hi" ? "खाना ऑर्डर करें" : "Order food"}</Link>
          <Link href="/shops/dwaartak-fresh">{lang === "hi" ? "किराना ख़रीदें" : "Shop groceries"}</Link>
          <Link href="/shops">{lang === "hi" ? "सभी दुकानें" : "All shops"}</Link>
          <Link href="/about">{lang === "hi" ? "हमारे बारे में" : "About us"}</Link>
        </div>
      </section>
    </div>
  );
}
