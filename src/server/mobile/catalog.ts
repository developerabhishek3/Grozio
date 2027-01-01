import "server-only";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { getSettings } from "@/server/settings";
import type { PlatformSettings } from "@/server/settings-defaults";
import { FOOD_TYPES } from "@/server/shop-availability";
import { getShopsForLocation, getActiveZones, getStoreLocation } from "@/server/store";
import { searchProducts, searchShops } from "@/server/services/search";
import { MENU_HIDDEN_CATEGORY_SLUGS, pickEverydayStaples } from "@/lib/catalogue";
import { PLATFORM_OWN_STOCK_CATEGORY_SLUGS, PLATFORM_SHOP_SLUG, isPlatformOwnStockCategory } from "@/lib/platform-stock";
import { isRemovedShop, REMOVED_SHOP_SLUGS } from "@/lib/removed-shops";
import { ordersAreOpen } from "@/lib/order-window";
import { getPublicLaunchOffer } from "@/server/launch-offer";
import {
  serializeBanner,
  serializeCategory,
  serializeCoupon,
  serializeProduct,
  serializeShop,
} from "./serialize";

export function publicSettings(s: PlatformSettings) {
  return {
    brand: s.brand,
    operations: {
      openTime: s.operations.openTime,
      closeTime: s.operations.closeTime,
      deliveryPromiseMin: s.operations.deliveryPromiseMin,
      deliveryPromiseMax: s.operations.deliveryPromiseMax,
      pharmacyEnabled: s.operations.pharmacyEnabled,
      foodEnabled: s.operations.foodEnabled,
    },
    delivery: {
      maxDistanceKm: s.delivery.maxDistanceKm,
      freeDeliveryAbovePaise: s.delivery.freeDeliveryAbovePaise,
    },
    orders: {
      minOrderPaise: s.orders.minOrderPaise,
      maxItemQty: s.orders.maxItemQty,
    },
  };
}

function closestFirst<T extends { delivery?: { serviceable?: boolean; distanceKm?: number; etaMinutes?: number } | null }>(list: T[]) {
  return [...list].sort((a, b) => {
    const aOk = a.delivery?.serviceable ? 0 : 1;
    const bOk = b.delivery?.serviceable ? 0 : 1;
    if (aOk !== bOk) return aOk - bOk;
    const aKm = a.delivery?.distanceKm ?? Number.POSITIVE_INFINITY;
    const bKm = b.delivery?.distanceKm ?? Number.POSITIVE_INFINITY;
    if (aKm !== bKm) return aKm - bKm;
    return (a.delivery?.serviceable ? a.delivery.etaMinutes ?? 999 : 999) - (b.delivery?.serviceable ? b.delivery.etaMinutes ?? 999 : 999);
  });
}

export async function mobileHome() {
  const [settings, user, loc, shops, zones] = await Promise.all([
    getSettings(),
    getCurrentUser(),
    getStoreLocation(),
    getShopsForLocation(),
    getActiveZones(),
  ]);
  const live = shops.filter((s) => s.gate.orderable && (s.delivery?.serviceable ?? true));
  const liveIds = live.map((s) => s.id);
  const foodShops = closestFirst(shops.filter((s) => FOOD_TYPES.includes(s.type))).slice(0, 8);
  const groceryShops = closestFirst(shops.filter((s) => !FOOD_TYPES.includes(s.type))).slice(0, 8);
  const now = new Date();
  const platformShop = live.find((s) => s.slug === PLATFORM_SHOP_SLUG);
  const ownStockCatIds = (
    await db.category.findMany({ where: { slug: { in: [...PLATFORM_OWN_STOCK_CATEGORY_SLUGS] } }, select: { id: true } })
  ).map((c) => c.id);
  const stapleWhere = {
    shopId: { in: liveIds.length ? liveIds : ["_none_"] },
    active: true,
    adminDisabled: false,
    category: { active: true },
    requiresPrescription: false,
    shop: { type: { notIn: FOOD_TYPES } },
    variants: { some: { active: true, stock: { gt: 0 } } },
    ...(ownStockCatIds.length && platformShop
      ? { OR: [{ categoryId: { notIn: ownStockCatIds } }, { shopId: platformShop.id }] }
      : {}),
  } as const;

  const [categories, bannersRaw, staplePool, coupons, launchOffer, recent] = await Promise.all([
    db.category.findMany({
      where: { active: true, slug: { notIn: MENU_HIDDEN_CATEGORY_SLUGS } },
      orderBy: { sortOrder: "asc" },
    }),
    db.banner.findMany({
      where: { active: true, OR: [{ startsAt: null }, { startsAt: { lte: now } }], AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }] },
      orderBy: { sortOrder: "asc" },
    }),
    liveIds.length
      ? db.product.findMany({
          where: stapleWhere,
          include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, shop: true, category: true },
          orderBy: [{ soldCount: "desc" }, { name: "asc" }],
          take: 120,
        })
      : Promise.resolve([]),
    db.coupon.findMany({ where: { active: true, startsAt: { lte: now }, endsAt: { gte: now } }, take: 6 }),
    getPublicLaunchOffer(now),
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

  const orderAgain = recent.length
    ? await db.product.findMany({
        where: { id: { in: recent.map((r) => r.productId) }, active: true, adminDisabled: false, category: { active: true } },
        include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, shop: true },
      })
    : [];

  const orderableIds = new Set(liveIds);
  const preferred = platformShop ? new Set([platformShop.id]) : undefined;
  const recommended = pickEverydayStaples(staplePool, 12, orderableIds, undefined, preferred);
  const banners = bannersRaw.filter((b) => b.link !== "/food" && !/food corner|खाना कॉर्नर/i.test(`${b.title} ${b.titleHi ?? ""}`));

  return {
    ok: true as const,
    ordersOpen: ordersAreOpen(),
    settings: publicSettings(settings),
    location: loc,
    zones: zones.map((z) => ({
      id: z.id,
      name: z.name,
      nameHi: z.nameHi,
      radiusKm: z.radiusKm,
      lat: z.centerLat,
      lng: z.centerLng,
    })),
    banners: banners.map(serializeBanner),
    categories: categories.map(serializeCategory),
    foodShops: foodShops.map(serializeShop),
    groceryShops: groceryShops.map(serializeShop),
    recommended: recommended.map(serializeProduct),
    orderAgain: orderAgain.map(serializeProduct),
    coupons: coupons.map(serializeCoupon),
    launchOffer,
    user: user ? { id: user.id, phone: user.phone, name: user.name, email: user.email, role: user.role } : null,
  };
}

export async function mobileShops() {
  const shops = await getShopsForLocation();
  return { ok: true as const, shops: shops.map(serializeShop) };
}

export async function mobileShopBySlug(slug: string, q?: string, cat?: string) {
  if (isRemovedShop(slug)) return { error: "Not found", status: 404 as const };
  const shops = await getShopsForLocation();
  const shop = shops.find((s) => s.slug === slug);
  if (!shop) return { error: "Not found", status: 404 as const };
  const products = await db.product.findMany({
    where: {
      shopId: shop.id,
      active: true,
      adminDisabled: false,
      category: { active: true },
      ...(cat ? { categoryId: cat } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { nameHi: { contains: q } },
              { brand: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, category: true, shop: true },
    orderBy: [{ soldCount: "desc" }, { name: "asc" }],
    take: 200,
  });
  const categories = await db.category.findMany({
    where: { active: true, products: { some: { shopId: shop.id, active: true, adminDisabled: false } } },
    orderBy: { sortOrder: "asc" },
  });
  return {
    ok: true as const,
    shop: serializeShop(shop),
    categories: categories.map(serializeCategory),
    products: products.map(serializeProduct),
  };
}

export async function mobileProduct(id: string) {
  const product = await db.product.findUnique({
    where: { id },
    include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, shop: true, category: true },
  });
  if (
    !product ||
    isRemovedShop(product.shop.slug) ||
    !product.active ||
    product.adminDisabled ||
    !product.category.active ||
    product.shop.status !== "ACTIVE"
  ) {
    return { error: "Not found", status: 404 as const };
  }
  const shops = await getShopsForLocation();
  const sv = shops.find((s) => s.id === product.shopId);
  const similar = await db.product.findMany({
    where: { categoryId: product.categoryId, id: { not: product.id }, active: true, adminDisabled: false, shop: { status: "ACTIVE", slug: { notIn: [...REMOVED_SHOP_SLUGS] } } },
    include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, shop: true },
    take: 6,
    orderBy: { soldCount: "desc" },
  });
  return {
    ok: true as const,
    product: serializeProduct(product),
    shop: sv ? serializeShop(sv) : serializeShop(product.shop),
    orderable: Boolean(sv?.gate.orderable && (sv.delivery?.serviceable ?? true)) && !product.requiresPrescription,
    similar: similar.map(serializeProduct),
  };
}

export async function mobileSearch(q: string, categoryId?: string) {
  const town = await db.town.findFirst({ where: { active: true }, orderBy: { createdAt: "asc" } });
  const [products, shops] = await Promise.all([
    searchProducts({ q, categoryId, townId: town?.id }, 40),
    searchShops(q, town?.id),
  ]);
  return {
    ok: true as const,
    products: products.map(serializeProduct),
    shops: shops.map(serializeShop),
  };
}

export async function mobileCategories() {
  const categories = await db.category.findMany({
    where: { active: true, slug: { notIn: MENU_HIDDEN_CATEGORY_SLUGS } },
    orderBy: { sortOrder: "asc" },
  });
  return { ok: true as const, categories: categories.map(serializeCategory) };
}

export async function mobileCategory(slug: string, shopId?: string) {
  const resolved = slug === "fruits-vegetables" ? "vegetables" : slug;
  const [category, all] = await Promise.all([
    db.category.findUnique({ where: { slug: resolved } }),
    db.category.findMany({ where: { active: true, slug: { notIn: MENU_HIDDEN_CATEGORY_SLUGS } }, orderBy: { sortOrder: "asc" } }),
  ]);
  if (!category || !category.active) return { error: "Not found", status: 404 as const };
  const shops = await getShopsForLocation();
  const platformShop = shops.find((s) => s.slug === PLATFORM_SHOP_SLUG);
  const ownStock = isPlatformOwnStockCategory(category.slug);
  const shopFilter = shopId ? shopId : ownStock && platformShop ? platformShop.id : { in: shops.map((s) => s.id) };
  const products = await db.product.findMany({
    where: {
      categoryId: category.id,
      active: true,
      adminDisabled: false,
      shopId: shopFilter,
    },
    include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, shop: true },
    orderBy: [{ soldCount: "desc" }, { name: "asc" }],
    take: 200,
  });
  return {
    ok: true as const,
    category: serializeCategory(category),
    categories: all.map(serializeCategory),
    products: products.map(serializeProduct),
  };
}

export async function mobileFood() {
  const shops = await getShopsForLocation();
  const food = closestFirst(shops.filter((s) => FOOD_TYPES.includes(s.type)));
  return { ok: true as const, shops: food.map(serializeShop) };
}

export async function mobileOffers() {
  const now = new Date();
  const [banners, coupons, launchOffer] = await Promise.all([
    db.banner.findMany({
      where: { active: true, OR: [{ startsAt: null }, { startsAt: { lte: now } }], AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }] },
      orderBy: { sortOrder: "asc" },
    }),
    db.coupon.findMany({ where: { active: true, startsAt: { lte: now }, endsAt: { gte: now } }, take: 12 }),
    getPublicLaunchOffer(now),
  ]);
  return {
    ok: true as const,
    banners: banners.map(serializeBanner),
    coupons: coupons.map(serializeCoupon),
    launchOffer,
  };
}
