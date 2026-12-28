import Link from "next/link";
import type { Product, ProductVariant, Shop } from "@prisma/client";
import { pick, type Lang, type TFn } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import type { ShopView } from "@/server/store";
import { AddToCart } from "./client-bits";
import { QuantityCard } from "./quantity-card";
import { parseMeasure } from "@/lib/quantities";
import { StoreImage } from "./store-image";
import { Badge } from "@/components/ui";

const TYPE_ICON: Record<string, string> = { GROCERY: "🛒", GENERAL: "🏪", SWEETS: "🍬", RESTAURANT: "🍽️", PHARMACY: "💊", BAKERY: "🍞", FRUITS_VEGETABLES: "🥦", STATIONERY: "✏️", OTHER: "🛍️" };

export function ProductImage({ url, name, icon = "🛍️", className = "h-28" }: { url: string | null; name: string; icon?: string; className?: string }) {
  return <StoreImage url={url} name={name} icon={icon} className={className} />;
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
  const quantitative = product.variants.length > 1 && (product.variants.some((variant) => parseMeasure(variant.label)) || product.tags.includes("fixed-packets"));
  const v = quantitative
    ? product.variants.find((variant) => parseMeasure(variant.label)?.amount === 1000 && variant.stock > 0)
      ?? product.variants.find((variant) => variant.stock > 0)
      ?? product.variants[0]
    : product.variants[0];
  if (!v) return null;
  const name = pick(lang, product.name, product.nameHi);
  const off = v.mrpPaise && v.mrpPaise > v.pricePaise ? Math.round(((v.mrpPaise - v.pricePaise) / v.mrpPaise) * 100) : 0;
  return (
    <div className="relative flex flex-col rounded-xl border border-gray-200 bg-white p-2.5">
      {!quantitative && off > 0 && <span className="absolute left-2 top-2 z-10 rounded-md bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{off}% {t("product.off")}</span>}
      <Link href={`/products/${product.id}`} className="block">
        <ProductImage url={product.imageUrl} name={name} icon={categoryIcon} />
        <div className="mt-2 line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-tight">{name}</div>
        {!quantitative && <div className="mt-0.5 text-xs text-gray-500">{v.label}</div>}
      </Link>
      {quantitative ? (
        <QuantityCard
          disabled={!orderable || product.requiresPrescription}
          shop={{ shopId: shop.id, shopName: shop.name, shopNameHi: shop.nameHi, shopSlug: shop.slug }}
          initialId={v.id}
          variants={product.variants.map((variant) => ({
            variantId: variant.id,
            productId: product.id,
            name: product.name,
            nameHi: product.nameHi,
            label: variant.label,
            pricePaise: variant.pricePaise,
            mrpPaise: variant.mrpPaise,
            imageUrl: product.imageUrl,
            stock: variant.stock,
          }))}
        />
      ) : (
      <div className="mt-auto flex items-end justify-between gap-1 pt-2">
        <div className="leading-tight">
          <div className="text-sm font-bold">{formatPaise(v.pricePaise)}</div>
          {off > 0 && <div className="text-[11px] text-gray-400 line-through">{formatPaise(v.mrpPaise)}</div>}
        </div>
        {product.variants.length > 1 ? (
          <Link href={`/products/${product.id}`} className="inline-flex min-h-11 items-center rounded-lg border border-brand-green px-2.5 text-xs font-bold text-brand-green">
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
      )}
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
        <StoreImage
          url={shop.imageUrl}
          name={pick(lang, shop.name, shop.nameHi)}
          icon={TYPE_ICON[shop.type] ?? "🛍️"}
          className="h-16"
          imgClassName="h-full w-full object-cover"
        />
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
