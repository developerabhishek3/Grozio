import { absoluteUrl, pageMetadata } from "@/lib/seo";
import { JsonLd } from "@/components/json-ld";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { isRemovedShop, REMOVED_SHOP_SLUGS } from "@/lib/removed-shops";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { getShopsForLocation } from "@/server/store";
import { AddToCart } from "@/components/store/client-bits";
import { ProductCard, ProductImage } from "@/components/store/cards";
import { Alert, Badge } from "@/components/ui";
import { CHOPATI_SLUG, isChopatiLive } from "@/lib/chopati";
import { ChopatiStatus } from "@/components/store/chopati-section";
import { ChopatiRefresh } from "@/components/store/chopati-refresh";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const p = await db.product.findUnique({ where: { id: (await params).id }, include: { shop: true } });
  if (p && isRemovedShop(p.shop.slug)) return { title: "Product" };
  if (!p) return { title: "Product" };
  return pageMetadata({
    title: `${p.name} — ${p.shop.name}`,
    description: `Order ${p.name} from ${p.shop.name} in Niwari with home delivery from DwaarTak.`,
    path: `/products/${encodeURIComponent(p.id)}`,
    image: p.imageUrl,
  });
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { t, lang }, user] = await Promise.all([params, getT(), getCurrentUser()]);
  const product = await db.product.findUnique({
    where: { id },
    include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, shop: true, category: true },
  });
  if (!product || isRemovedShop(product.shop.slug) || !product.active || product.adminDisabled || !product.category.active || product.shop.status !== "ACTIVE") notFound();
  const shops = await getShopsForLocation();
  const sv = shops.find((s) => s.id === product.shopId);
  const orderable = Boolean(sv?.gate.orderable && (sv.delivery?.serviceable ?? true)) && !product.requiresPrescription;
  const name = pick(lang, product.name, product.nameHi);
  const isAdmin = user?.role === "ADMIN";
  const similar = await db.product.findMany({
    where: { categoryId: product.categoryId, id: { not: product.id }, active: true, adminDisabled: false, shop: { status: "ACTIVE", slug: { notIn: [...REMOVED_SHOP_SLUGS] } } },
    include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, shop: true },
    take: 6,
    orderBy: { soldCount: "desc" },
  });
  const shopRef = { shopId: product.shop.id, shopName: product.shop.name, shopNameHi: product.shop.nameHi, shopSlug: product.shop.slug };

  return (
    <div>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.name,
          description: product.description || `${product.name} from ${product.shop.name}, available on DwaarTak in Niwari.`,
          url: absoluteUrl(`/products/${encodeURIComponent(product.id)}`),
          ...(product.imageUrl ? { image: [absoluteUrl(product.imageUrl)] } : {}),
          ...(product.brand ? { brand: { "@type": "Brand", name: product.brand } } : {}),
          offers: product.variants.map((v) => ({
            "@type": "Offer",
            name: v.label,
            url: absoluteUrl(`/products/${encodeURIComponent(product.id)}`),
            price: (v.pricePaise / 100).toFixed(2),
            priceCurrency: "INR",
            availability: v.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
            seller: { "@type": "Organization", name: product.shop.name },
          })),
        }}
      />
      <div className="grid gap-6 rounded-2xl bg-white p-4 md:grid-cols-2 md:p-6">
        <ProductImage url={product.imageUrl} name={name} icon={product.category.icon} className="h-64 md:h-96" />
        <div>
          <Link href={`/categories/${product.category.slug}`} className="text-xs font-semibold text-brand-green">
            {product.category.icon} {pick(lang, product.category.name, product.category.nameHi)}
          </Link>
          <h1 className="mt-1 text-2xl font-black">{name}</h1>
          {sv && product.shop.slug === CHOPATI_SLUG && (
            <div className="mt-2">
              <ChopatiRefresh initialLive={isChopatiLive()} />
              <ChopatiStatus shop={sv} lang={lang} />
            </div>
          )}
          {isAdmin && (
            <Link
              href={`/admin/products/${product.id}`}
              className="mt-2 inline-flex rounded-lg bg-yellow-100 px-3 py-1.5 text-sm font-bold text-yellow-900 hover:bg-yellow-200"
            >
              ✎ Edit price & details (Admin)
            </Link>
          )}
          {product.brand && (
            <div className="text-sm text-gray-600">
              {t("product.brand")}: {product.brand}
            </div>
          )}
          {product.isVeg != null && <Badge tone={product.isVeg ? "green" : "red"} className="mt-2">{product.isVeg ? `● ${t("common.veg")}` : `● ${t("common.nonveg")}`}</Badge>}

          <div className="mt-4">
            <div className="mb-2 text-sm font-semibold">{t("product.variants")}</div>
            <div className="space-y-2">
              {product.variants.map((v) => {
                const off = v.mrpPaise && v.mrpPaise > v.pricePaise ? Math.round(((v.mrpPaise - v.pricePaise) / v.mrpPaise) * 100) : 0;
                return (
                  <div key={v.id} className="flex items-center justify-between rounded-xl border border-gray-200 p-3">
                    <div>
                      <div className="font-semibold">{v.label}</div>
                      <div className="text-sm">
                        <b>{formatPaise(v.pricePaise)}</b>
                        {off > 0 && (
                          <>
                            {" "}
                            <span className="text-gray-400 line-through">
                              {t("product.mrp")} {formatPaise(v.mrpPaise)}
                            </span>{" "}
                            <span className="font-semibold text-blue-600">
                              {off}% {t("product.off")}
                            </span>
                          </>
                        )}
                      </div>
                      {v.stock > 0 && v.stock <= v.lowStockThreshold && <div className="text-xs font-semibold text-orange-600">{t("product.onlyLeft", { n: v.stock })}</div>}
                    </div>
                    <AddToCart size="lg" disabled={!orderable} shop={shopRef} variant={{ variantId: v.id, productId: product.id, name: product.name, nameHi: product.nameHi, label: v.label, pricePaise: v.pricePaise, mrpPaise: v.mrpPaise, imageUrl: product.imageUrl, stock: v.stock }} />
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-gray-500">
              {t("product.inclTaxes")}
              {product.taxRateBps > 0 && ` · ${t("product.gst")} ${product.taxRateBps / 100}%`}
            </p>
          </div>

          {product.requiresPrescription && <div className="mt-3"><Alert tone="red">{t("product.prescriptionRequired")}</Alert></div>}
          {product.restrictionNote && <div className="mt-3"><Alert tone="yellow">{t("product.restricted")}: {product.restrictionNote}</Alert></div>}

          <div className="mt-4 rounded-xl bg-gray-50 p-3 text-sm">
            {t("product.soldBy")}{" "}
            <Link href={`/shops/${product.shop.slug}`} className="font-bold text-brand-green">
              {pick(lang, product.shop.name, product.shop.nameHi)}
            </Link>
            {sv?.delivery?.serviceable && (
              <span className="text-gray-600">
                {" "}
                · ⏱ {sv.delivery.etaMinutes} {t("home.mins")}
              </span>
            )}
          </div>
          {product.description && (
            <div className="mt-4">
              <h2 className="font-semibold">{t("product.description")}</h2>
              <p className="mt-1 whitespace-pre-line text-sm text-gray-700">{pick(lang, product.description, product.descriptionHi)}</p>
            </div>
          )}
        </div>
      </div>
      {similar.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-3 text-lg font-bold">{t("home.recommended")}</h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
            {similar.map((p) => (
              <ProductCard key={p.id} product={p} shop={p.shop} lang={lang} t={t} orderable={Boolean(shops.find((s) => s.id === p.shopId)?.gate.orderable)} categoryIcon={product.category.icon} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
