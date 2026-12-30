import { absoluteUrl, pageMetadata } from "@/lib/seo";
import { JsonLd } from "@/components/json-ld";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { FOOD_TYPES } from "@/server/shop-availability";
import { getShopsForLocation } from "@/server/store";
import { ProductCard } from "@/components/store/cards";
import { StoreImage } from "@/components/store/store-image";
import { HScroll } from "@/components/h-scroll";
import { Alert, Badge, EmptyState, cn } from "@/components/ui";
import { CHOPATI_CATEGORIES, CHOPATI_SLUG, isChopatiLive } from "@/lib/chopati";
import { MENU_SECTIONS } from "@/lib/menu-sections";
import { isRemovedShop, REMOVED_STORE_SLUGS } from "@/lib/removed-shops";
import { ChopatiStatus } from "@/components/store/chopati-section";
import { ChopatiRefresh } from "@/components/store/chopati-refresh";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (isRemovedShop(slug)) return { title: "Shop" };
  const s = await db.shop.findUnique({ where: { slug } });
  if (!s) return { title: "Shop" };
  return pageMetadata({
    title: `${s.name}, Niwari`,
    description: s.description || `View the menu and products from ${s.name} and order home delivery in Niwari with DwaarTak.`,
    path: `/shops/${encodeURIComponent(s.slug)}`,
    image: s.imageUrl,
  });
}

export default async function ShopPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ cat?: string; q?: string; section?: string }>;
}) {
  const [{ slug }, sp, { t, lang }] = await Promise.all([
    params,
    searchParams,
    getT(),
  ]);
  if (REMOVED_STORE_SLUGS.includes(slug)) permanentRedirect("/shops/dwaartak-fresh");
  if (isRemovedShop(slug)) notFound();
  const shops = await getShopsForLocation();
  const shop = shops.find((s) => s.slug === slug);
  if (!shop) notFound();

  const menuSections = Object.hasOwn(MENU_SECTIONS, slug) ? MENU_SECTIONS[slug] : undefined;
  const selectedSection = menuSections?.find((section) => section.id === sp.section);

  const [products, reviews] = await Promise.all([
    db.product.findMany({
      where: {
        shopId: shop.id,
        active: true,
        adminDisabled: false,
        category: { active: true },
        ...(sp.cat ? { categoryId: sp.cat } : {}),
        ...(slug === CHOPATI_SLUG && CHOPATI_CATEGORIES.some((c) => c.id === sp.section)
          ? { tags: { has: `chopati:${sp.section}` } }
          : {}),
        ...(selectedSection ? { tags: { has: `menu:${selectedSection.id}` } } : {}),
        ...(sp.q
          ? {
              OR: [
                { name: { contains: sp.q, mode: "insensitive" } },
                { nameHi: { contains: sp.q } },
                { brand: { contains: sp.q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        variants: { where: { active: true }, orderBy: { sortOrder: "asc" } },
        category: true,
      },
      orderBy:
        slug === CHOPATI_SLUG || menuSections
          ? [{ createdAt: "asc" }]
          : [{ category: { sortOrder: "asc" } }, { soldCount: "desc" }],
    }),
    db.review.findMany({
      where: { shopId: shop.id, hidden: false, comment: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { user: { select: { name: true } } },
    }),
  ]);
  if (slug === "bikaner-misthan-bhandar") {
    // Show the sweets updated from the shop's photos first.
    const sections = ["barfi", "peda", "ladoo", "syrup", "gazak", "chaap"];
    const rank = (tags: string[]) => {
      const section = tags.find((tag) => tag.startsWith("menu:"))?.slice(5);
      const index = section ? sections.indexOf(section) : -1;
      return index < 0 ? sections.length : index;
    };
    products.sort((x, y) => rank(x.tags) - rank(y.tags));
  }
  if (slug === "bikaner-misthan-bhandar" || slug === "mohit-sweets") {
    const listRank = (tags: string[]) => {
      const tag = tags.find((value) => value.startsWith("sweets-list:"));
      return tag ? Number(tag.slice("sweets-list:".length)) : 1000;
    };
    products.sort((x, y) => listRank(x.tags) - listRank(y.tags));
  }
  const cats =
    slug === "dwaartak-fresh" && sp.cat
      ? await db.category.findMany({
          where: {
            active: true,
            products: { some: { shopId: shop.id, active: true, adminDisabled: false } },
          },
          orderBy: { sortOrder: "asc" },
        })
      : [...new Map(products.map((p) => [p.categoryId, p.category])).values()];
  const orderable = shop.gate.orderable && (shop.delivery?.serviceable ?? true);
  const isFood = FOOD_TYPES.includes(shop.type);

  return (
    <div>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": shop.type === "RESTAURANT" ? "Restaurant" : shop.type === "BAKERY" ? "Bakery" : "Store",
          name: shop.name,
          ...(shop.nameHi ? { alternateName: shop.nameHi } : {}),
          url: absoluteUrl(`/shops/${encodeURIComponent(shop.slug)}`),
          ...(shop.description ? { description: shop.description } : {}),
          ...(shop.imageUrl ? { image: absoluteUrl(shop.imageUrl) } : {}),
          address: {
            "@type": "PostalAddress",
            streetAddress: shop.addressLine,
            addressLocality: "Niwari",
            addressRegion: "Madhya Pradesh",
            postalCode: shop.pinCode,
            addressCountry: "IN",
          },
        }}
      />
      <div className="rounded-2xl bg-white p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-3">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl md:h-24 md:w-24">
              <StoreImage
                url={shop.imageUrl}
                name={pick(lang, shop.name, shop.nameHi)}
                icon={isFood ? "🍽️" : "🏪"}
                className="h-20 md:h-24"
                imgClassName="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-black">
                {pick(lang, shop.name, shop.nameHi)}
              </h1>
              <p className="text-sm text-gray-600">{shop.addressLine}</p>
              {shop.description && (
                <p className="mt-1 text-sm">
                  {pick(lang, shop.description, shop.descriptionHi)}
                </p>
              )}
            </div>
          </div>
          {shop.ratingCount > 0 && (
            <Badge tone="green">
              ⭐ {shop.ratingAvg.toFixed(1)} · {shop.ratingCount}{" "}
              {t("shop.ratings")}
            </Badge>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-sm">
          {shop.delivery?.serviceable && (
            <span>
              ⏱ {t("shop.deliveryIn")}{" "}
              <b>
                {shop.delivery.etaMinutes} {t("home.mins")}
              </b>
            </span>
          )}
          <span>
            {t("shop.minOrder")} <b>{formatPaise(shop.minOrderPaise)}</b>
          </span>
          {shop.delivery?.serviceable && (
            <span>
              🛵 {t("cart.deliveryFee")}{" "}
              <b>
                {shop.delivery.feePaise === 0
                  ? t("cart.free")
                  : formatPaise(shop.delivery.feePaise)}
              </b>
            </span>
          )}
        </div>
        {slug === CHOPATI_SLUG && (
          <div className="mt-3">
            <ChopatiRefresh initialLive={isChopatiLive()} />
            <ChopatiStatus shop={shop} lang={lang} />
          </div>
        )}
        <div className="mt-3 space-y-2">
          {!shop.gate.orderable && (
            <Alert tone="red">
              {shop.gate.reason === "compliance"
                ? t("shop.compliancePending")
                : shop.gate.reason === "closed"
                  ? t("shop.closedNow")
                  : t("shop.notAccepting")}
            </Alert>
          )}
          {shop.delivery && !shop.delivery.serviceable && (
            <Alert tone="yellow">{t("shop.outOfRange")}</Alert>
          )}
        </div>
      </div>

      <form className="mt-4" action={`/shops/${shop.slug}`}>
        {selectedSection && <input type="hidden" name="section" value={selectedSection.id} />}
        <input
          name="q"
          defaultValue={sp.q}
          placeholder={`${t("common.search")} ${pick(lang, shop.name, shop.nameHi)}…`}
          className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm"
        />
      </form>
      {slug === CHOPATI_SLUG && (
        <HScroll className="mt-3 flex gap-2 pb-1">
          <Link
            href={`/shops/${shop.slug}`}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-xs font-semibold",
              !CHOPATI_CATEGORIES.some((c) => c.id === sp.section)
                ? "border-orange-700 bg-orange-700 text-white"
                : "bg-white",
            )}
          >
            {t("shop.allMenu")}
          </Link>
          {CHOPATI_CATEGORIES.map((c) => (
            <Link
              key={c.id}
              href={`/shops/${shop.slug}?section=${c.id}`}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-3 text-xs font-semibold",
                sp.section === c.id ? "border-orange-700 bg-orange-700 text-white" : "bg-white",
              )}
            >
              <span aria-hidden>{c.icon}</span> {pick(lang, c.en, c.hi)}
            </Link>
          ))}
        </HScroll>
      )}
      {menuSections && (
        <HScroll className="mt-3 flex gap-2 pb-1">
          {[{ id: "", en: t("shop.allMenu"), hi: t("shop.allMenu") }, ...menuSections].map((section) => {
            const active = (selectedSection?.id ?? "") === section.id;
            const query = new URLSearchParams();
            if (section.id) query.set("section", section.id);
            if (sp.q) query.set("q", sp.q);
            return (
              <Link
                key={section.id}
                href={`/shops/${shop.slug}${query.size ? `?${query.toString()}` : ""}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-xs font-semibold",
                  active ? "border-brand-green bg-green-50 text-brand-green" : "bg-white",
                )}
              >
                {pick(lang, section.en, section.hi)}
              </Link>
            );
          })}
        </HScroll>
      )}
      {!menuSections && cats.length > 1 && (
        <HScroll className="mt-3 flex gap-2">
          <Link
            href={`/shops/${shop.slug}`}
            className={cn(
              "inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-3 text-xs font-semibold",
              !sp.cat
                ? "border-brand-green bg-green-50 text-brand-green"
                : "bg-white",
            )}
          >
            {isFood ? t("shop.allMenu") : t("shop.allProducts")}
          </Link>
          {cats.map((c) => (
            <Link
              key={c.id}
              href={`/shops/${shop.slug}?cat=${c.id}`}
              className={cn(
                "inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-3 text-xs font-semibold",
                sp.cat === c.id
                  ? "border-brand-green bg-green-50 text-brand-green"
                  : "bg-white",
              )}
            >
              {c.icon} {pick(lang, c.name, c.nameHi)}
            </Link>
          ))}
        </HScroll>
      )}

      <div className="mt-4">
        {products.length === 0 ? (
          <EmptyState title={isFood ? t("shop.noMenu") : t("shop.noProducts")} />
        ) : slug === "dwaartak-fresh" ? (
          <div className="space-y-6">
            {[...new Map(products.map((p) => [p.categoryId, p.category])).values()].map((c) => (
              <section key={c.id}>
                <h2 className="mb-3 text-lg font-bold">
                  <span aria-hidden>{c.icon}</span> {pick(lang, c.name, c.nameHi)}
                </h2>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {products.filter((p) => p.categoryId === c.id).map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      shop={shop}
                      lang={lang}
                      t={t}
                      orderable={orderable}
                      categoryIcon={p.category.icon}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {products.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                shop={shop}
                lang={lang}
                t={t}
                orderable={orderable}
                categoryIcon={p.category.icon}
              />
            ))}
          </div>
        )}
      </div>

      {reviews.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-lg font-bold">⭐ {t("shop.ratings")}</h2>
          <div className="space-y-2">
            {reviews.map((r) => (
              <div key={r.id} className="rounded-xl bg-white p-3 text-sm">
                <div className="font-semibold">
                  {"★".repeat(r.shopRating)}
                  {"☆".repeat(5 - r.shopRating)}{" "}
                  <span className="font-normal text-gray-500">
                    · {r.user.name ?? "Customer"} ·{" "}
                    {formatDate(r.createdAt, lang)}
                  </span>
                </div>
                <p className="mt-1">{r.comment}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
