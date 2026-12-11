import Link from "next/link";
import type { Product, ProductVariant, Shop } from "@prisma/client";
import { pick, type Lang, type TFn } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { publicUrl } from "@/server/storage";
import type { ShopView } from "@/server/store";
import { AddToCart } from "./client-bits";
import { Badge } from "@/components/ui";

const TYPE_ICON: Record<string, string> = { GROCERY: "🛒", GENERAL: "🏪", SWEETS: "🍬", RESTAURANT: "🍽️", PHARMACY: "💊", BAKERY: "🍞", FRUITS_VEGETABLES: "🥦", STATIONERY: "✏️", OTHER: "🛍️" };

export function ProductImage({ url, name, icon = "🛍️", className = "h-28" }: { url: string | null; name: string; icon?: string; className?: string }) {
  const src = publicUrl(url);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={name} loading="lazy" decoding="async" className={`${className} w-full rounded-lg bg-gray-50 object-contain`} />
  ) : (
    <div className={`${className} flex w-full items-center justify-center rounded-lg bg-gradient-to-br from-yellow-50 to-green-50 text-4xl`} aria-hidden>
      {icon}
    </div>
  );
}

export function ProductCard({
  product,
  shop,
  lang,
  t,
  orderable,
  categoryIcon,
}: {
  product: Product & { variants: ProductVariant[] };
  shop: Pick<Shop, "id" | "name" | "nameHi" | "slug">;
  lang: Lang;
  t: TFn;
  orderable: boolean;
  categoryIcon?: string;
}) {
  const v = product.variants[0];
  if (!v) return null;
  const name = pick(lang, product.name, product.nameHi);
  const off = v.mrpPaise && v.mrpPaise > v.pricePaise ? Math.round(((v.mrpPaise - v.pricePaise) / v.mrpPaise) * 100) : 0;
  return (
    <div className="relative flex flex-col rounded-xl border border-gray-200 bg-white p-2.5">
      {off > 0 && <span className="absolute left-2 top-2 z-10 rounded-md bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{off}% {t("product.off")}</span>}
      <Link href={`/products/${product.id}`} className="block">
        <ProductImage url={product.imageUrl} name={name} icon={categoryIcon} />
        <div className="mt-2 line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-tight">{name}</div>
        <div className="mt-0.5 text-xs text-gray-500">{v.label}</div>
      </Link>
      <div className="mt-auto flex items-end justify-between gap-1 pt-2">
        <div className="leading-tight">
          <div className="text-sm font-bold">{formatPaise(v.pricePaise)}</div>
          {off > 0 && <div className="text-[11px] text-gray-400 line-through">{formatPaise(v.mrpPaise)}</div>}
        </div>
        {product.variants.length > 1 ? (
          <Link href={`/products/${product.id}`} className="rounded-lg border border-brand-green px-2 py-1 text-xs font-bold text-brand-green">
            {product.variants.length} {lang === "hi" ? "विकल्प" : "options"}
          </Link>
        ) : (
          <AddToCart
            disabled={!orderable || product.requiresPrescription}
            shop={{ shopId: shop.id, shopName: shop.name, shopNameHi: shop.nameHi, shopSlug: shop.slug }}
            variant={{ variantId: v.id, productId: product.id, name: product.name, nameHi: product.nameHi, label: v.label, pricePaise: v.pricePaise, mrpPaise: v.mrpPaise, imageUrl: product.imageUrl, stock: v.stock }}
          />
        )}
      </div>
    </div>
  );
}

export function ShopCard({ shop, lang, t }: { shop: ShopView; lang: Lang; t: TFn }) {
  const status = !shop.gate.orderable
    ? shop.gate.reason === "compliance"
      ? t("shop.compliancePending")
      : shop.gate.reason === "closed"
        ? t("shop.closedNow")
        : t("shop.notAccepting")
    : shop.delivery && !shop.delivery.serviceable
      ? t("shop.outOfRange")
      : null;
  return (
    <Link href={`/shops/${shop.slug}`} className="flex gap-3 rounded-xl border border-gray-200 bg-white p-3 hover:border-brand-green">
      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-yellow-50 text-3xl">
        {shop.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={publicUrl(shop.imageUrl)!} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : (
          TYPE_ICON[shop.type]
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-bold">{pick(lang, shop.name, shop.nameHi)}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-gray-600">
          {shop.ratingCount > 0 && <span>⭐ {shop.ratingAvg.toFixed(1)} ({shop.ratingCount})</span>}
          {shop.delivery?.serviceable && (
            <span>
              ⏱ {shop.delivery.etaMinutes} {t("home.mins")} · {shop.delivery.distanceKm.toFixed(1)} {t("common.km")}
            </span>
          )}
          <span>
            {t("shop.minOrder")} {formatPaise(shop.minOrderPaise)}
          </span>
        </div>
        {status && (
          <Badge tone={shop.gate.orderable ? "yellow" : "red"} className="mt-1">
            {status}
          </Badge>
        )}
        {shop.featured && !status && <Badge tone="green" className="mt-1">★ Featured</Badge>}
      </div>
    </Link>
  );
}
