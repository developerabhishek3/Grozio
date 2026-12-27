import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { getShopsForLocation } from "@/server/store";
import { ShopCard } from "@/components/store/cards";
import { HScroll } from "@/components/h-scroll";
import { EmptyState, PageHeader, cn } from "@/components/ui";

const TYPES = ["GROCERY", "SWEETS", "RESTAURANT", "BAKERY"] as const;
const LABEL: Record<string, [string, string]> = {
  GROCERY: ["Grocery", "किराना"],
  GENERAL: ["General store", "जनरल स्टोर"],
  SWEETS: ["Sweets & snacks", "मिठाई और नाश्ता"],
  RESTAURANT: ["Restaurant", "रेस्टोरेंट"],
  BAKERY: ["Bakery", "बेकरी"],
  PHARMACY: ["Pharmacy", "दवा"],
};

export async function generateMetadata() {
  const { t, lang } = await getT();
  return pageMetadata({ title: lang === "hi" ? t("nav.shops") : "Restaurants, Sweet Shops & Groceries in Niwari", description: "Browse restaurants, sweet shops and DwaarTak's own grocery store for home delivery in Niwari.", path: "/shops" });
}

export default async function ShopsPage({ searchParams }: { searchParams: Promise<{ type?: string; sort?: string }> }) {
  const [{ t, lang }, sp] = await Promise.all([getT(), searchParams]);
  let shops = await getShopsForLocation();
  if (sp.type === "GROCERY" || sp.type === "GENERAL") {
    shops = shops.filter((s) => s.slug === "dwaartak-fresh");
  } else if (sp.type) {
    shops = shops.filter((s) => s.type === sp.type);
  }
  if (sp.sort === "rating") shops = [...shops].sort((a, b) => b.ratingAvg - a.ratingAvg);
  if (sp.sort === "eta") shops = [...shops].sort((a, b) => (a.delivery?.serviceable ? a.delivery.etaMinutes : 999) - (b.delivery?.serviceable ? b.delivery.etaMinutes : 999));
  const chip = (active: boolean) => cn("inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-3 text-xs font-semibold", active ? "border-brand-green bg-green-50 text-brand-green" : "border-gray-200 bg-white");

  return (
    <div>
      <PageHeader title={t("nav.shops")} />
      <HScroll className="mb-4 flex gap-2">
        <Link href="/shops" className={chip(!sp.type)}>
          {t("common.all")}
        </Link>
        {TYPES.map((ty) => (
          <Link key={ty} href={`/shops?type=${ty}${sp.sort ? `&sort=${sp.sort}` : ""}`} className={chip(sp.type === ty)}>
            {LABEL[ty][lang === "hi" ? 1 : 0]}
          </Link>
        ))}
        <span className="mx-1 border-l" />
        <Link href={`/shops?${sp.type ? `type=${sp.type}&` : ""}sort=rating`} className={chip(sp.sort === "rating")}>
          ⭐ {t("search.sort.rating")}
        </Link>
        <Link href={`/shops?${sp.type ? `type=${sp.type}&` : ""}sort=eta`} className={chip(sp.sort === "eta")}>
          ⏱ {t("search.sort.eta")}
        </Link>
      </HScroll>
      {shops.length === 0 ? (
        <EmptyState icon="🏪" title={t("home.noShops")} />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {shops.map((s) => (
            <ShopCard key={s.id} shop={s} lang={lang} t={t} />
          ))}
        </div>
      )}
    </div>
  );
}
