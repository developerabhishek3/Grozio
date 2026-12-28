import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { getShopsForLocation } from "@/server/store";
import { dedupeProductsByName, MENU_HIDDEN_CATEGORY_SLUGS } from "@/lib/catalogue";
import { isPlatformOwnStockCategory, PLATFORM_SHOP_SLUG } from "@/lib/platform-stock";
import { ProductCard } from "@/components/store/cards";
import { HScroll } from "@/components/h-scroll";
import { EmptyState, PageHeader, cn } from "@/components/ui";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const c = await db.category.findUnique({ where: { slug: (await params).slug } });
  if (!c) return { title: "Category" };
  return pageMetadata({ title: `${c.name} in Niwari`, description: `Order ${c.name} online in Niwari with home delivery from DwaarTak.`, path: `/categories/${encodeURIComponent(c.slug)}` });
}

export default async function CategoryPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ shop?: string }> }) {
  const [{ slug }, sp, { t, lang }] = await Promise.all([params, searchParams, getT()]);
  if (slug === "fruits-vegetables") {
    redirect(sp.shop ? `/categories/vegetables?shop=${encodeURIComponent(sp.shop)}` : "/categories/vegetables");
  }
  const [category, all] = await Promise.all([db.category.findUnique({ where: { slug } }), db.category.findMany({ where: { active: true, slug: { notIn: MENU_HIDDEN_CATEGORY_SLUGS } }, orderBy: { sortOrder: "asc" } })]);
  if (!category || !category.active) notFound();
  const shops = await getShopsForLocation();
  const platformShop = shops.find((s) => s.slug === PLATFORM_SHOP_SLUG);
  const ownStock = isPlatformOwnStockCategory(category.slug);
  // Fruits/veg + dairy: only DwaarTak Fresh (platform own stock), never partner kirana.
  const shopFilter = sp.shop
    ? sp.shop
    : ownStock && platformShop
      ? platformShop.id
      : { in: shops.map((s) => s.id) };
  const orderable = new Set(shops.filter((s) => s.gate.orderable && (s.delivery?.serviceable ?? true)).map((s) => s.id));
  const preferred = platformShop ? new Set([platformShop.id]) : undefined;
  const showAllSweets = category.slug === "sweets";
  const productsRaw = await db.product.findMany({
    where: {
      categoryId: category.id,
      active: true,
      adminDisabled: false,
      shopId: showAllSweets
        ? { in: shops.filter((s) => !sp.shop || s.id === sp.shop).map((s) => s.id) }
        : shopFilter,
      ...(showAllSweets ? { variants: { some: { active: true } } } : {}),
    },
    include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, shop: true },
    orderBy: [{ soldCount: "desc" }, { name: "asc" }],
    ...(showAllSweets ? {} : { take: 200 }),
  });
  if (showAllSweets) {
    const rank = (tags: string[]) => {
      const tag = tags.find((value) => value.startsWith("sweets-list:"));
      return tag ? Number(tag.slice("sweets-list:".length)) : 1000;
    };
    productsRaw.sort((a, b) => rank(a.tags) - rank(b.tags));
  }
  // Sweets include every shop's listing. Other categories show one card per product name.
  const products = sp.shop || showAllSweets ? productsRaw : dedupeProductsByName(productsRaw, orderable, preferred);

  return (
    <div className="flex gap-3">
      <aside className="sticky top-32 hidden h-[calc(100vh-9rem)] w-48 shrink-0 overflow-y-auto rounded-xl bg-white p-2 md:block">
        {all.map((c) => (
          <Link key={c.id} href={`/categories/${c.slug}`} className={cn("flex items-center gap-2 rounded-lg px-2 py-2 text-sm", c.id === category.id ? "bg-green-50 font-bold text-brand-green" : "hover:bg-gray-50")}>
            <span aria-hidden>{c.icon}</span> {pick(lang, c.name, c.nameHi)}
          </Link>
        ))}
      </aside>
      <div className="min-w-0 flex-1">
        <PageHeader title={`${category.icon} ${pick(lang, category.name, category.nameHi)}`} subtitle={`${products.length} ${t("common.items")}`} />
        <HScroll className="-mx-3 mb-3 flex gap-2 px-3 md:hidden">
          {all.map((c) => (
            <Link key={c.id} href={`/categories/${c.slug}`} className={cn("inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-3 text-xs font-semibold", c.id === category.id ? "border-brand-green bg-green-50 text-brand-green" : "border-gray-200 bg-white")}>
              {c.icon} {pick(lang, c.name, c.nameHi)}
            </Link>
          ))}
        </HScroll>
        {products.length === 0 ? (
          <EmptyState title={t("common.none")} />
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {products.map((p) => (
              showAllSweets ? (
                <div key={p.id} className="flex min-w-0 flex-col [&>div:first-child]:flex-1">
                  <ProductCard product={p} shop={p.shop} lang={lang} t={t} orderable={orderable.has(p.shopId)} categoryIcon={category.icon} />
                  <Link href={`/shops/${p.shop.slug}`} className="mt-1 truncate px-1 py-1 text-xs text-gray-600 hover:underline">
                    {pick(lang, p.shop.name, p.shop.nameHi)}
                  </Link>
                </div>
              ) : (
                <ProductCard key={p.id} product={p} shop={p.shop} lang={lang} t={t} orderable={orderable.has(p.shopId)} categoryIcon={category.icon} />
              )
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
