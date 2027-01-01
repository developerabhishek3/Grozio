import "server-only";
import { db } from "@/lib/db";
import { inclusiveTax, bpsOf } from "@/lib/money";
import { getSettings, type PlatformSettings } from "../settings";
import { couponDiscount, quoteDelivery, type DeliveryQuote } from "../pricing";
import { shopGate, type ShopGate } from "../shop-availability";
import { isLaunchOfferCode, launchOfferPublicState } from "@/lib/launch-offer";

export type CartLineInput = { variantId: string; qty: number };

export type QuoteLine = {
  variantId: string;
  productId: string;
  name: string;
  nameHi: string | null;
  variantLabel: string;
  imageUrl: string | null;
  unitPricePaise: number;
  mrpPaise: number | null;
  taxRateBps: number;
  qty: number;
  requestedQty: number;
  stock: number;
  lineTotalPaise: number;
  categoryId: string;
  issue: null | "unavailable" | "out_of_stock" | "qty_reduced" | "prescription";
};

export type CouponIssue = "invalid" | "expired" | "min_order" | "limit" | "already_used" | "first_order" | "not_applicable" | "login";

export type Quote = {
  shop: { id: string; name: string; nameHi: string | null; slug: string; minOrderPaise: number; commissionBps: number };
  gate: ShopGate;
  lines: QuoteLine[];
  itemsTotalPaise: number;
  mrpTotalPaise: number;
  taxPaise: number;
  delivery: DeliveryQuote | null;
  deliveryFeePaise: number;
  discountPaise: number;
  promoCreditPaise: number;
  coupon: { id: string; code: string } | null;
  couponIssue: CouponIssue | null;
  couponWaived: boolean;
  totalPaise: number;
  savingsPaise: number;
  belowMinOrderByPaise: number;
  commissionPaise: number;
  vendorPayablePaise: number;
  ok: boolean;
};

export async function buildQuote(args: {
  shopId: string;
  items: CartLineInput[];
  drop?: { lat: number; lng: number } | null;
  couponCode?: string | null;
  customerId?: string | null;
  usePromoCredit?: boolean;
  settings?: PlatformSettings;
}): Promise<Quote | null> {
  const settings = args.settings ?? (await getSettings());
  const shop = await db.shop.findUnique({ where: { id: args.shopId } });
  if (!shop) return null;
  const gate = shopGate(shop, settings);

  const merged = new Map<string, number>();
  for (const i of args.items) {
    if (!Number.isInteger(i.qty) || i.qty <= 0) continue;
    merged.set(i.variantId, Math.min((merged.get(i.variantId) ?? 0) + i.qty, settings.orders.maxItemQty));
  }
  const variants = await db.productVariant.findMany({
    where: { id: { in: [...merged.keys()] } },
    include: { product: { include: { category: true } } },
  });

  const lines: QuoteLine[] = [];
  for (const v of variants) {
    if (v.product.shopId !== shop.id) continue; // one shop per checkout
    const requestedQty = merged.get(v.id)!;
    const available = v.active && v.product.active && !v.product.adminDisabled && v.product.category.active;
    let issue: QuoteLine["issue"] = null;
    let qty = requestedQty;
    if (v.product.requiresPrescription) {
      issue = "prescription";
      qty = 0;
    } else if (!available) {
      issue = "unavailable";
      qty = 0;
    } else if (v.stock <= 0) {
      issue = "out_of_stock";
      qty = 0;
    } else if (v.stock < requestedQty) {
      issue = "qty_reduced";
      qty = v.stock;
    }
    lines.push({
      variantId: v.id,
      productId: v.productId,
      name: v.product.name,
      nameHi: v.product.nameHi,
      variantLabel: v.label,
      imageUrl: v.product.imageUrl,
      unitPricePaise: v.pricePaise,
      mrpPaise: v.mrpPaise,
      taxRateBps: v.product.taxRateBps,
      qty,
      requestedQty,
      stock: v.stock,
      lineTotalPaise: v.pricePaise * qty,
      categoryId: v.product.categoryId,
      issue,
    });
  }

  const sellable = lines.filter((l) => l.qty > 0);
  const itemsTotalPaise = sellable.reduce((s, l) => s + l.lineTotalPaise, 0);
  const mrpTotalPaise = sellable.reduce((s, l) => s + (l.mrpPaise ?? l.unitPricePaise) * l.qty, 0);
  const taxPaise = sellable.reduce((s, l) => s + inclusiveTax(l.lineTotalPaise, l.taxRateBps), 0);

  let delivery: DeliveryQuote | null = null;
  if (args.drop) {
    const zones = await db.serviceZone.findMany({ where: { townId: shop.townId, active: true } });
    delivery = quoteDelivery(settings, shop, args.drop, zones, itemsTotalPaise);
  }
  let deliveryFeePaise = delivery?.serviceable ? delivery.feePaise : 0;

  // Coupon
  let discountPaise = 0;
  let coupon: Quote["coupon"] = null;
  let couponIssue: CouponIssue | null = null;
  let couponWaived = false;
  if (args.couponCode) {
    const code = args.couponCode.trim().toUpperCase();
    const c = await db.coupon.findUnique({ where: { code } });
    const now = new Date();
    const launch = isLaunchOfferCode(code);
    if (launch && launchOfferPublicState(c, now) === "ended") {
      couponIssue = "expired";
    } else if (launch && c && args.customerId) {
      const prior = await db.couponRedemption.count({ where: { couponId: c.id, userId: args.customerId } });
      if (prior >= 1) couponIssue = "already_used";
    }
    if (!couponIssue && (!c || !c.active)) couponIssue = launch ? "expired" : "invalid";
    else if (!couponIssue && c && (c.startsAt > now || c.endsAt < now)) couponIssue = "expired";
    else if (!couponIssue && c && c.usageLimit != null && c.usedCount >= c.usageLimit) couponIssue = launch ? "expired" : "limit";
    else if (!couponIssue && c?.shopId && c.shopId !== shop.id) couponIssue = "not_applicable";
    else if (!couponIssue && !args.customerId) couponIssue = "login";
    else if (!couponIssue && c && args.customerId) {
      const couponCategory = c.categoryId
        ? await db.category.findUnique({ where: { id: c.categoryId }, select: { slug: true } })
        : null;
      const couponCategoryIds = c.categoryId
        ? couponCategory?.slug === "fruits-vegetables"
          ? (await db.category.findMany({
              where: { slug: { in: ["fruits-vegetables", "vegetables", "fruits"] } },
              select: { id: true },
            })).map((category) => category.id)
          : [c.categoryId]
        : [];
      const eligiblePaise = c.categoryId
        ? sellable.filter((l) => couponCategoryIds.includes(l.categoryId)).reduce((s, l) => s + l.lineTotalPaise, 0)
        : itemsTotalPaise;
      if (eligiblePaise === 0) couponIssue = "not_applicable";
      else if (itemsTotalPaise < c.minOrderPaise) couponIssue = "min_order";
      else {
        const [userUses, priorOrders] = await Promise.all([
          db.couponRedemption.count({
            where: launch
              ? { couponId: c.id, userId: args.customerId }
              : { couponId: c.id, userId: args.customerId, reversed: false },
          }),
          c.firstOrderOnly
            ? db.order.count({ where: { customerId: args.customerId, status: { notIn: ["CANCELLED", "PAYMENT_FAILED", "PENDING_PAYMENT", "REJECTED"] } } })
            : Promise.resolve(0),
        ]);
        const perUserLimit = launch ? 1 : c.perUserLimit;
        if (userUses >= perUserLimit) couponIssue = launch ? "already_used" : "limit";
        else if (c.firstOrderOnly && priorOrders > 0) couponIssue = "first_order";
        else {
          const d = couponDiscount(c, eligiblePaise, deliveryFeePaise);
          discountPaise = Math.min(d.itemDiscount, itemsTotalPaise);
          deliveryFeePaise = Math.max(0, deliveryFeePaise - d.deliveryDiscount);
          coupon = { id: c.id, code: c.code };
        }
      }
    }
    if (launch && couponIssue === "expired") couponWaived = true;
  }

  let promoCreditPaise = 0;
  if (args.usePromoCredit && args.customerId) {
    const u = await db.user.findUnique({ where: { id: args.customerId }, select: { promoCreditPaise: true } });
    promoCreditPaise = Math.min(u?.promoCreditPaise ?? 0, Math.max(0, itemsTotalPaise - discountPaise));
  }

  const totalPaise = Math.max(0, itemsTotalPaise - discountPaise - promoCreditPaise + deliveryFeePaise);
  const savingsPaise = mrpTotalPaise - itemsTotalPaise + discountPaise + promoCreditPaise;
  const minOrder = Math.max(shop.minOrderPaise, settings.orders.minOrderPaise);
  const belowMinOrderByPaise = Math.max(0, minOrder - itemsTotalPaise);
  const commissionPaise = bpsOf(itemsTotalPaise, shop.commissionBps);

  const ok =
    gate.orderable &&
    sellable.length > 0 &&
    lines.every((l) => l.issue === null) &&
    belowMinOrderByPaise === 0 &&
    delivery?.serviceable === true &&
    (!args.couponCode || coupon !== null || couponWaived);

  return {
    shop: {
      id: shop.id,
      name: shop.name,
      nameHi: shop.nameHi,
      slug: shop.slug,
      minOrderPaise: minOrder,
      commissionBps: shop.commissionBps,
    },
    gate,
    lines,
    itemsTotalPaise,
    mrpTotalPaise,
    taxPaise,
    delivery,
    deliveryFeePaise,
    discountPaise,
    promoCreditPaise,
    coupon,
    couponIssue,
    couponWaived,
    totalPaise,
    savingsPaise,
    belowMinOrderByPaise,
    commissionPaise,
    vendorPayablePaise: itemsTotalPaise - commissionPaise,
    ok,
  };
}
