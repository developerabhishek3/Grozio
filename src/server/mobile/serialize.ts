import "server-only";
import type { Category, Product, ProductVariant, Shop } from "@prisma/client";
import { env } from "@/lib/env";
import type { ShopView } from "@/server/store";

function mobileAssetBase() {
  const fromEnv = process.env.MOBILE_APP_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  if (process.env.NODE_ENV !== "production") return "http://10.0.2.2:3000";
  return env.appUrl.replace(/\/$/, "");
}

/** Absolute URLs for native apps (Android emulator cannot use localhost). */
export function publicUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const base = mobileAssetBase();
  if (/^(https?:|data:)/i.test(url)) {
    if (process.env.NODE_ENV === "production") return url;
    return url
      .replace(/^http:\/\/localhost(?::\d+)?/i, base)
      .replace(/^http:\/\/127\.0\.0\.1(?::\d+)?/i, base);
  }
  return url.startsWith("/") ? `${base}${url}` : `${base}/${url}`;
}

export function serializeShop(s: Shop | ShopView) {
  const gate = "gate" in s ? s.gate : undefined;
  const delivery = "delivery" in s ? s.delivery : undefined;
  return {
    id: s.id,
    slug: s.slug,
    name: s.name,
    nameHi: s.nameHi,
    type: s.type,
    description: s.description,
    descriptionHi: s.descriptionHi,
    imageUrl: publicUrl(s.imageUrl),
    addressLine: s.addressLine,
    landmark: s.landmark,
    pinCode: s.pinCode,
    lat: s.lat,
    lng: s.lng,
    minOrderPaise: s.minOrderPaise,
    ratingAvg: s.ratingAvg,
    ratingCount: s.ratingCount,
    prepTimeMinutes: s.prepTimeMinutes,
    openingHours: s.openingHours,
    isAcceptingOrders: s.isAcceptingOrders,
    featured: s.featured,
    gate: gate ?? null,
    delivery: delivery ?? null,
  };
}

export function serializeVariant(v: ProductVariant) {
  const off = v.mrpPaise && v.mrpPaise > v.pricePaise ? Math.round(((v.mrpPaise - v.pricePaise) / v.mrpPaise) * 100) : 0;
  return {
    id: v.id,
    label: v.label,
    unit: v.unit,
    pricePaise: v.pricePaise,
    mrpPaise: v.mrpPaise,
    stock: v.stock,
    off,
  };
}

export function serializeProduct(
  p: Product & { variants: ProductVariant[]; shop?: Pick<Shop, "id" | "name" | "nameHi" | "slug">; category?: Pick<Category, "id" | "slug" | "name" | "nameHi" | "icon"> },
) {
  return {
    id: p.id,
    shopId: p.shopId,
    categoryId: p.categoryId,
    name: p.name,
    nameHi: p.nameHi,
    description: p.description,
    descriptionHi: p.descriptionHi,
    brand: p.brand,
    imageUrl: publicUrl(p.imageUrl),
    isVeg: p.isVeg,
    requiresPrescription: p.requiresPrescription,
    soldCount: p.soldCount,
    variants: p.variants.map(serializeVariant),
    shop: p.shop
      ? { id: p.shop.id, name: p.shop.name, nameHi: p.shop.nameHi, slug: p.shop.slug }
      : undefined,
    category: p.category
      ? { id: p.category.id, slug: p.category.slug, name: p.category.name, nameHi: p.category.nameHi, icon: p.category.icon }
      : undefined,
  };
}

export function serializeCategory(c: Pick<Category, "id" | "slug" | "name" | "nameHi" | "icon" | "sortOrder">) {
  return { id: c.id, slug: c.slug, name: c.name, nameHi: c.nameHi, icon: c.icon, sortOrder: c.sortOrder };
}

export function serializeBanner(b: {
  id: string;
  title: string;
  titleHi: string | null;
  subtitle: string | null;
  subtitleHi: string | null;
  imageUrl: string | null;
  bgColor: string;
  link: string | null;
}) {
  return {
    id: b.id,
    title: b.title,
    titleHi: b.titleHi,
    subtitle: b.subtitle,
    subtitleHi: b.subtitleHi,
    imageUrl: publicUrl(b.imageUrl),
    bgColor: b.bgColor,
    link: b.link,
  };
}

export function serializeCoupon(c: {
  code: string;
  description: string;
  descriptionHi: string | null;
  type: string;
  value: number;
  minOrderPaise: number;
}) {
  return {
    code: c.code,
    description: c.description,
    descriptionHi: c.descriptionHi,
    type: c.type,
    value: c.value,
    minOrderPaise: c.minOrderPaise,
  };
}

export function serializeAddress(a: {
  id: string;
  label: string;
  contactName: string;
  contactPhone: string;
  house: string;
  locality: string;
  road: string | null;
  landmark: string | null;
  ward: string | null;
  city: string;
  pinCode: string;
  instructions: string | null;
  lat: number;
  lng: number;
  isDefault: boolean;
}) {
  return {
    id: a.id,
    label: a.label,
    contactName: a.contactName,
    contactPhone: a.contactPhone,
    house: a.house,
    locality: a.locality,
    road: a.road,
    landmark: a.landmark,
    ward: a.ward,
    city: a.city,
    pinCode: a.pinCode,
    instructions: a.instructions,
    lat: a.lat,
    lng: a.lng,
    isDefault: a.isDefault,
  };
}

type OrderRow = {
  id: string;
  orderNo: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  itemsTotalPaise: number;
  discountPaise: number;
  deliveryFeePaise: number;
  totalPaise: number;
  deliveryOtp?: string;
  etaMinutes: number;
  instructions: string | null;
  addressSnapshot: unknown;
  placedAt: Date | null;
  deliveredAt: Date | null;
  createdAt?: Date;
  couponCode?: string | null;
  promoCreditPaise?: number;
  cancelReason?: string | null;
  rejectReason?: string | null;
  failReason?: string | null;
  dropLat?: number;
  dropLng?: number;
  otpAttempts?: number;
  pickedUpAt?: Date | null;
  shop: {
    id: string;
    name: string;
    nameHi: string | null;
    slug: string;
    imageUrl: string | null;
    addressLine?: string | null;
    landmark?: string | null;
    contactPhone?: string | null;
    lat?: number;
    lng?: number;
  };
  items?: {
    nameSnapshot: string;
    nameHiSnapshot: string | null;
    variantLabel: string;
    qty: number;
    unitPricePaise: number;
    lineTotalPaise: number;
    variantId?: string;
    productId?: string;
    mrpPaise?: number | null;
  }[];
};

export function serializeOrder(o: OrderRow, opts: { includeOtp?: boolean } = {}) {
  return {
    id: o.id,
    orderNo: o.orderNo,
    status: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    itemsTotalPaise: o.itemsTotalPaise,
    discountPaise: o.discountPaise,
    deliveryFeePaise: o.deliveryFeePaise,
    totalPaise: o.totalPaise,
    etaMinutes: o.etaMinutes,
    instructions: o.instructions,
    addressSnapshot: o.addressSnapshot,
    placedAt: o.placedAt?.toISOString() ?? null,
    deliveredAt: o.deliveredAt?.toISOString() ?? null,
    createdAt: o.createdAt?.toISOString() ?? o.placedAt?.toISOString() ?? null,
    couponCode: o.couponCode ?? null,
    promoCreditPaise: o.promoCreditPaise ?? 0,
    cancelReason: o.cancelReason ?? null,
    rejectReason: o.rejectReason ?? null,
    failReason: o.failReason ?? null,
    dropLat: o.dropLat ?? null,
    dropLng: o.dropLng ?? null,
    otpAttempts: o.otpAttempts ?? 0,
    pickedUpAt: o.pickedUpAt?.toISOString() ?? null,
    deliveryOtp: opts.includeOtp ? o.deliveryOtp ?? null : undefined,
    shop: {
      id: o.shop.id,
      name: o.shop.name,
      nameHi: o.shop.nameHi,
      slug: o.shop.slug,
      imageUrl: publicUrl(o.shop.imageUrl),
      addressLine: o.shop.addressLine ?? null,
      landmark: o.shop.landmark ?? null,
      contactPhone: o.shop.contactPhone ?? null,
      lat: o.shop.lat ?? null,
      lng: o.shop.lng ?? null,
    },
    items: (o.items ?? []).map((i) => ({
      name: i.nameSnapshot,
      nameHi: i.nameHiSnapshot,
      variantLabel: i.variantLabel,
      qty: i.qty,
      unitPricePaise: i.unitPricePaise,
      lineTotalPaise: i.lineTotalPaise,
      variantId: i.variantId,
      productId: i.productId,
      mrpPaise: i.mrpPaise ?? null,
    })),
  };
}
