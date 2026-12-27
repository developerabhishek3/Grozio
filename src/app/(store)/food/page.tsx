import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { FOOD_TYPES } from "@/server/shop-availability";
import { getShopsForLocation } from "@/server/store";
import { ProductCard, ShopCard } from "@/components/store/cards";
import { HScroll } from "@/components/h-scroll";
import { ChopatiSection } from "@/components/store/chopati-section";
import { EmptyState, PageHeader, cn } from "@/components/ui";

const FOOD_FILTERS = [
  { id: "", en: "All food", hi: "सभी खाना" },
  { id: "RESTAURANT", en: "Restaurants", hi: "रेस्टोरेंट" },
  { id: "SWEETS", en: "Sweets & snacks", hi: "मिठाई और नाश्ता" },
  { id: "BAKERY", en: "Bakery", hi: "बेकरी" },
] as const;

export async function generateMetadata() {
  const { t, lang } = await getT();
  return pageMetadata({ title: lang === "hi" ? t("food.title") : "Order Food Online in Niwari", description: "Order meals, snacks, sweets and cakes from restaurants and sweet shops in Niwari with DwaarTak.", path: "/food" });
}

export default async function FoodCornerPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; sort?: string; open?: string }>;
}) {
  const [{ t, lang }, sp] = await Promise.all([getT(), searchParams]);
  let shops = (await getShopsForLocation()).filter((s) => FOOD_TYPES.includes(s.type));
  if (sp.type && FOOD_TYPES.includes(sp.type as (typeof FOOD_TYPES)[number])) {
    shops = shops.filter((s) => s.type === sp.type);
  }
  if (sp.open === "1") {
    shops = shops.filter((s) => s.gate.orderable && (s.delivery?.serviceable ?? true));
  }
  if (sp.sort === "rating") shops = [...shops].sort((a, b) => b.ratingAvg - a.ratingAvg);
  else if (sp.sort === "eta") {
    shops = [...shops].sort(
      (a, b) => (a.delivery?.serviceable ? a.delivery.etaMinutes : 999) - (b.delivery?.serviceable ? b.delivery.etaMinutes : 999),
    );
  } else {
    // Default: deliverable first, then closest to the customer pin
    shops = [...shops].sort((a, b) => {
      const ao = a.gate.orderable && (a.delivery?.serviceable ?? true) ? 0 : 1;
      const bo = b.gate.orderable && (b.delivery?.serviceable ?? true) ? 0 : 1;
      if (ao !== bo) return ao - bo;
      const aKm = a.delivery?.distanceKm ?? Number.POSITIVE_INFINITY;
      const bKm = b.delivery?.distanceKm ?? Number.POSITIVE_INFINITY;
      if (aKm !== bKm) return aKm - bKm;
      return b.ratingAvg - a.ratingAvg;
    });
  }

  const liveIds = shops.filter((s) => s.gate.orderable).map((s) => s.id);
  const dishes = liveIds.length
    ? await db.product.findMany({
        where: {
          shopId: { in: liveIds },
          active: true,
          adminDisabled: false,
          category: { active: true },
          variants: { some: { active: true, stock: { gt: 0 } } },
        },
        include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, shop: true, category: true },
        orderBy: [{ soldCount: "desc" }, { createdAt: "desc" }],
        take: 12,
      })
    : [];

  const qs = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { type: sp.type, sort: sp.sort, open: sp.open, ...extra };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/food?${s}` : "/food";
  };
  const chip = (active: boolean) =>
    cn("inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-3 text-xs font-semibold", active ? "border-orange-500 bg-orange-50 text-orange-800" : "border-gray-200 bg-white");

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-orange-500 via-orange-400 to-amber-300 p-5 text-white shadow-sm md:p-7">
        <p className="text-xs font-bold uppercase tracking-wide text-white/90">{t("food.badge")}</p>
        <h1 className="mt-1 text-2xl font-black md:text-3xl">{t("food.title")}</h1>
        <p className="mt-2 max-w-xl text-sm font-medium text-white/95 md:text-base">{t("food.subtitle")}</p>
        <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full bg-white/20 px-3 py-1 backdrop-blur-sm">{t("food.stepPick")}</span>
          <span className="rounded-full bg-white/20 px-3 py-1 backdrop-blur-sm">{t("food.stepPay")}</span>
          <span className="rounded-full bg-white/20 px-3 py-1 backdrop-blur-sm">{t("food.stepTrack")}</span>
        </div>
      </div>

      {(!sp.type || sp.type === "RESTAURANT") && (
        <ChopatiSection shops={sp.open === "1" ? shops.filter((s) => s.gate.orderable) : shops} lang={lang} t={t} />
      )}

      <PageHeader title={t("food.nearby")} subtitle={pick(lang, `${shops.length} kitchens & sweet shops`, `${shops.length} किचन और मिठाई दुकानें`)} />

      <HScroll className="-mx-3 flex gap-2 px-3 md:mx-0 md:px-0">
        {FOOD_FILTERS.map((f) => (
          <Link key={f.id || "all"} href={qs({ type: f.id || undefined, sort: sp.sort, open: sp.open })} className={chip((sp.type ?? "") === f.id)}>
            {lang === "hi" ? f.hi : f.en}
          </Link>
        ))}
        <span className="mx-0.5 border-l border-gray-200" />
        <Link href={qs({ open: sp.open === "1" ? undefined : "1" })} className={chip(sp.open === "1")}>
          🟢 {t("food.openNow")}
        </Link>
        <Link href={qs({ sort: sp.sort === "eta" ? undefined : "eta" })} className={chip(sp.sort === "eta")}>
          ⏱ {t("search.sort.eta")}
        </Link>
        <Link href={qs({ sort: sp.sort === "rating" ? undefined : "rating" })} className={chip(sp.sort === "rating")}>
          ⭐ {t("search.sort.rating")}
        </Link>
      </HScroll>

      {shops.length === 0 ? (
        <EmptyState icon="🍽️" title={t("food.empty")}>
          <Link href="/vendor/register" className="font-semibold text-brand-green">
            {t("nav.sellWithUs")} →
          </Link>
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {shops.map((s) => (
            <ShopCard key={s.id} shop={s} lang={lang} t={t} />
          ))}
        </div>
      )}

      {dishes.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold">{t("food.popularDishes")}</h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
            {dishes.map((p) => (
              <ProductCard key={p.id} product={p} shop={p.shop} lang={lang} t={t} orderable categoryIcon={p.category.icon} />
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-orange-100 bg-orange-50/60 p-4 md:p-5">
        <h2 className="font-bold text-orange-950">{t("food.howTitle")}</h2>
        <ol className="mt-3 grid gap-3 text-sm text-orange-950/90 md:grid-cols-3">
          <li className="rounded-xl bg-white/80 p-3">
            <div className="text-lg font-black text-orange-600">1</div>
            <div className="mt-1 font-semibold">{t("food.how1")}</div>
          </li>
          <li className="rounded-xl bg-white/80 p-3">
            <div className="text-lg font-black text-orange-600">2</div>
            <div className="mt-1 font-semibold">{t("food.how2")}</div>
          </li>
          <li className="rounded-xl bg-white/80 p-3">
            <div className="text-lg font-black text-orange-600">3</div>
            <div className="mt-1 font-semibold">{t("food.how3")}</div>
          </li>
        </ol>
      </section>
    </div>
  );
}
