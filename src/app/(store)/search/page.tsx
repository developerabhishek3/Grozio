import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { searchProducts, searchShops, type SearchFilters } from "@/server/services/search";
import { getDefaultTown, getShopsForLocation } from "@/server/store";
import { dedupeProductsByName } from "@/lib/catalogue";
import { PLATFORM_SHOP_SLUG } from "@/lib/platform-stock";
import { ProductCard, ShopCard } from "@/components/store/cards";
import { EmptyState, PageHeader } from "@/components/ui";
import type { ShopType } from "@prisma/client";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("search.title") };
}

type SP = { q?: string; min?: string; max?: string; stock?: string; sort?: string; type?: string; cat?: string };

export default async function SearchPage({ searchParams }: { searchParams: Promise<SP> }) {
  const [sp, { t, lang }, town] = await Promise.all([searchParams, getT(), getDefaultTown()]);
  const q = (sp.q ?? "").slice(0, 60);
  const filters: SearchFilters = {
    q,
    minPricePaise: sp.min ? Number(sp.min) * 100 : undefined,
    maxPricePaise: sp.max ? Number(sp.max) * 100 : undefined,
    inStockOnly: sp.stock === "1",
    sort: (sp.sort as SearchFilters["sort"]) ?? "relevance",
    shopType: (sp.type as ShopType) || undefined,
    categoryId: sp.cat || undefined,
    townId: town?.id,
  };
  const [products, shopsMatched, located, categories] = await Promise.all([
    q ? searchProducts(filters) : Promise.resolve([]),
    q ? searchShops(q, town?.id) : Promise.resolve([]),
    getShopsForLocation(),
    db.category.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  const byId = new Map(located.map((s) => [s.id, s]));
  const orderable = (id: string) => {
    const s = byId.get(id);
    return Boolean(s?.gate.orderable && (s.delivery?.serviceable ?? true));
  };
  const orderableIds = new Set(located.filter((s) => s.gate.orderable && (s.delivery?.serviceable ?? true)).map((s) => s.id));
  const platformId = located.find((s) => s.slug === PLATFORM_SHOP_SLUG)?.id;
  const preferred = platformId ? new Set([platformId]) : undefined;
  const sweetsCategoryId = categories.find((c) => c.slug === "sweets")?.id;
  const deduped = new Set(
    dedupeProductsByName(
      products.filter((p) => p.categoryId !== sweetsCategoryId),
      orderableIds,
      preferred,
    ).map((p) => p.id),
  );
  let sorted = products.filter((p) => p.categoryId === sweetsCategoryId || deduped.has(p.id));
  if (sp.sort === "eta") {
    sorted = [...sorted].sort((a, b) => {
      const ea = byId.get(a.shopId)?.delivery;
      const eb = byId.get(b.shopId)?.delivery;
      return (ea?.serviceable ? ea.etaMinutes : 999) - (eb?.serviceable ? eb.etaMinutes : 999);
    });
  }
  const catIcon = Object.fromEntries(categories.map((c) => [c.id, c.icon]));

  return (
    <div>
      <PageHeader title={q ? t("search.results", { q }) : t("search.title")} />
      <form className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-white p-3 text-sm md:grid-cols-7" action="/search">
        <input name="q" defaultValue={q} className="col-span-2 h-10 rounded-lg border px-3" placeholder={t("home.searchPlaceholder")} aria-label={t("common.search")} />
        <input name="min" type="number" min={0} defaultValue={sp.min} className="h-10 rounded-lg border px-3" placeholder={t("search.priceMin")} aria-label={t("search.priceMin")} />
        <input name="max" type="number" min={0} defaultValue={sp.max} className="h-10 rounded-lg border px-3" placeholder={t("search.priceMax")} aria-label={t("search.priceMax")} />
        <select name="sort" defaultValue={sp.sort ?? "relevance"} className="h-10 rounded-lg border px-2" aria-label={t("search.sort")}>
          <option value="relevance">{t("search.sort.relevance")}</option>
          <option value="popular">{t("search.sort.popular")}</option>
          <option value="priceAsc">{t("search.sort.priceAsc")}</option>
          <option value="priceDesc">{t("search.sort.priceDesc")}</option>
          <option value="rating">{t("search.sort.rating")}</option>
          <option value="eta">{t("search.sort.eta")}</option>
        </select>
        <select name="cat" defaultValue={sp.cat ?? ""} className="h-10 rounded-lg border px-2" aria-label={t("nav.categories")}>
          <option value="">{t("nav.categories")}: {t("common.all")}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {pick(lang, c.name, c.nameHi)}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1">
            <input type="checkbox" name="stock" value="1" defaultChecked={sp.stock === "1"} /> {t("search.inStock")}
          </label>
          <button className="ml-auto h-10 rounded-lg bg-brand-green px-3 font-semibold text-white">{t("common.apply")}</button>
        </div>
      </form>

      {!q ? (
        <EmptyState icon="🔎" title={t("home.searchPlaceholder")} />
      ) : (
        <>
          {shopsMatched.length > 0 && (
            <section className="mb-5">
              <h2 className="mb-2 font-bold">{t("search.shops")}</h2>
              <div className="grid gap-3 md:grid-cols-3">
                {shopsMatched.map((s) => byId.get(s.id) && <ShopCard key={s.id} shop={byId.get(s.id)!} lang={lang} t={t} />)}
              </div>
            </section>
          )}
          <h2 className="mb-2 font-bold">
            {t("search.products")} ({sorted.length})
          </h2>
          {sorted.length === 0 ? (
            <EmptyState icon="🤔" title={t("search.noResults")} />
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
              {sorted.map((p) => (
                <div key={p.id}>
                  <ProductCard product={p} shop={p.shop} lang={lang} t={t} orderable={orderable(p.shopId)} categoryIcon={catIcon[p.categoryId]} />
                  <div className="mt-1 truncate px-1 text-[11px] text-gray-500">{pick(lang, p.shop.name, p.shop.nameHi)}</div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
