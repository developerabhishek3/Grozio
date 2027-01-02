import "server-only";
import { z } from "zod";
import type { OrderStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { startOfIstDay, startOfIstMonth } from "@/lib/time";
import { vendorBalance, riderBalance } from "@/server/services/ledger";
import { assertVendorShop } from "@/server/vendor";
import { assertRider } from "@/server/rider";
import { assertSubadmin } from "@/server/subadmin";
import { completeDelivery, confirmPickup, failDelivery, riderRespond, startDelivery } from "@/server/services/delivery";
import { resolveCancelRequest, transitionOrder, OrderError } from "@/server/services/orders";
import { audit } from "@/server/audit";
import { serializeOrder } from "./serialize";
import { applyStaffShopOpen } from "@/server/shop-open";

export async function mobileVendorHome() {
  const { shop } = await assertVendorShop();
  const today = startOfIstDay();
  const month = startOfIstMonth();
  const [todayCount, pending, inProgress, completedToday, monthAgg, productCount, outOfStock, lowStock, recent, balance] =
    await Promise.all([
      db.order.count({ where: { shopId: shop.id, placedAt: { gte: today } } }),
      db.order.count({ where: { shopId: shop.id, status: "PLACED" } }),
      db.order.count({ where: { shopId: shop.id, status: { in: ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "RIDER_ASSIGNED"] } } }),
      db.order.count({ where: { shopId: shop.id, status: "DELIVERED", deliveredAt: { gte: today } } }),
      db.order.aggregate({
        where: { shopId: shop.id, status: "DELIVERED", deliveredAt: { gte: month } },
        _sum: { itemsTotalPaise: true, vendorPayablePaise: true },
      }),
      db.product.count({ where: { shopId: shop.id, active: true } }),
      db.productVariant.count({ where: { product: { shopId: shop.id, active: true }, active: true, stock: 0 } }),
      db.productVariant.findMany({
        where: { product: { shopId: shop.id, active: true }, active: true, stock: { gt: 0, lte: 5 } },
        include: { product: { select: { name: true, nameHi: true } } },
        take: 12,
        orderBy: { stock: "asc" },
      }),
      db.order.findMany({ where: { shopId: shop.id, placedAt: { not: null } }, orderBy: { placedAt: "desc" }, take: 12, include: { shop: true, items: true } }),
      vendorBalance(shop.id),
    ]);
  return {
    ok: true as const,
    shop: {
      id: shop.id,
      name: shop.name,
      nameHi: shop.nameHi,
      slug: shop.slug,
      isAcceptingOrders: shop.isAcceptingOrders,
      ratingAvg: shop.ratingAvg,
      ratingCount: shop.ratingCount,
    },
    stats: {
      todayCount,
      pending,
      inProgress,
      completedToday,
      monthSalesPaise: monthAgg._sum.itemsTotalPaise ?? 0,
      vendorPayablePaise: monthAgg._sum.vendorPayablePaise ?? 0,
      productCount,
      outOfStock,
      balancePaise: balance.balance,
    },
    lowStock: lowStock.map((v) => ({ id: v.id, label: v.label, stock: v.stock, name: v.product.name, nameHi: v.product.nameHi })),
    recent: recent.map((o) => serializeOrder(o)),
  };
}

export async function mobileVendorAction(body: unknown) {
  const { user, shop } = await assertVendorShop();
  const data = z.discriminatedUnion("op", [
    z.object({ op: z.literal("toggleAccepting") }),
    z.object({ op: z.literal("updateStock"), variantId: z.string().min(1), stock: z.number().int().min(0).max(100000) }),
  ]).parse(body);
  if (data.op === "toggleAccepting") {
    if (!shop.isAcceptingOrders && shop.openOverride === "CLOSED") {
      return { error: "DwaarTak staff closed this shop. Ask them to open it again.", status: 403 as const };
    }
    await db.shop.update({ where: { id: shop.id }, data: { isAcceptingOrders: !shop.isAcceptingOrders } });
    await audit({ actorId: user.id, actorRole: "VENDOR", action: shop.isAcceptingOrders ? "shop.pause" : "shop.resume", entity: "shop", entityId: shop.id });
    return { ok: true as const, isAcceptingOrders: !shop.isAcceptingOrders };
  }
  const v = await db.productVariant.findFirst({ where: { id: data.variantId, product: { shopId: shop.id } } });
  if (!v) throw new OrderError("not_found");
  const res = await db.productVariant.updateMany({ where: { id: data.variantId, stock: v.stock }, data: { stock: data.stock } });
  if (res.count !== 1) return { error: "Stock just changed — refresh and retry", status: 409 as const };
  if (data.stock !== v.stock) {
    await db.inventoryMovement.create({ data: { variantId: data.variantId, delta: data.stock - v.stock, reason: "MANUAL", actorId: user.id } });
  }
  return { ok: true as const };
}

export async function mobileRiderHome() {
  const { rider } = await assertRider();
  const today = startOfIstDay();
  const include = { order: { include: { shop: true, items: true } } } as const;
  const [offers, active, todayDone, todayEarn, bal] = await Promise.all([
    db.deliveryAssignment.findMany({ where: { riderId: rider.id, status: "OFFERED" }, include, orderBy: { offeredAt: "asc" } }),
    db.deliveryAssignment.findMany({ where: { riderId: rider.id, status: { in: ["ACCEPTED", "PICKED_UP"] } }, include, orderBy: { offeredAt: "asc" } }),
    db.deliveryAssignment.count({ where: { riderId: rider.id, status: "COMPLETED", completedAt: { gte: today } } }),
    db.ledgerEntry.aggregate({
      where: { account: "RIDER", riderId: rider.id, type: { in: ["RIDER_EARNING", "RIDER_INCENTIVE"] }, createdAt: { gte: today } },
      _sum: { amountPaise: true },
    }),
    riderBalance(rider.id),
  ]);
  const mapAssignment = (a: (typeof offers)[number]) => ({
    id: a.id,
    status: a.status,
    order: serializeOrder(a.order, { includeOtp: false }),
    earningPaise: a.order.riderEarningPaise,
    distanceKm: a.order.distanceKm,
    paymentMethod: a.order.paymentMethod,
  });
  return {
    ok: true as const,
    rider: {
      id: rider.id,
      fullName: rider.fullName,
      isOnline: rider.isOnline,
      verified: rider.verificationStatus === "VERIFIED" && rider.active,
      verificationStatus: rider.verificationStatus,
    },
    stats: {
      todayDone,
      todayEarnPaise: todayEarn._sum.amountPaise ?? 0,
      pendingPaise: bal.earnings - bal.paidOut,
      codHeldPaise: bal.codHeld,
    },
    offers: offers.map(mapAssignment),
    active: active.map(mapAssignment),
  };
}

export async function mobileRiderAction(body: unknown) {
  const { user, rider } = await assertRider();
  const data = z.discriminatedUnion("op", [
    z.object({ op: z.literal("online"), online: z.boolean(), lat: z.number().optional(), lng: z.number().optional() }),
    z.object({ op: z.literal("respond"), assignmentId: z.string().min(1), accept: z.boolean(), reason: z.string().max(120).optional() }),
    z.object({ op: z.literal("step"), orderId: z.string().min(1), step: z.enum(["pickup", "start", "fail"]), reason: z.string().max(200).optional() }),
    z.object({ op: z.literal("complete"), orderId: z.string().min(1), otp: z.string().regex(/^\d{4,6}$/), codCollected: z.boolean().optional() }),
  ]).parse(body);

  if (data.op === "online") {
    if (rider.verificationStatus !== "VERIFIED" || !rider.active) throw new OrderError("rider_not_verified");
    const loc = data.lat != null && data.lng != null ? { lastLat: data.lat, lastLng: data.lng, lastSeenAt: new Date() } : {};
    await db.deliveryProfile.update({ where: { id: rider.id }, data: { isOnline: data.online, ...(data.online ? loc : {}) } });
    return { ok: true as const, isOnline: data.online };
  }
  if (data.op === "respond") {
    await riderRespond(data.assignmentId, user.id, data.accept, data.reason);
    return { ok: true as const };
  }
  if (data.op === "complete") {
    await completeDelivery(data.orderId, user.id, data.otp, data.codCollected === true);
    return { ok: true as const };
  }
  if (data.step === "pickup") await confirmPickup(data.orderId, user.id);
  else if (data.step === "start") await startDelivery(data.orderId, user.id);
  else await failDelivery(data.orderId, user.id, data.reason ?? "Delivery failed");
  return { ok: true as const };
}

export async function mobileRiderAssignment(orderId: string) {
  const { rider } = await assertRider();
  const a = await db.deliveryAssignment.findFirst({
    where: { orderId, riderId: rider.id },
    orderBy: { offeredAt: "desc" },
    include: { order: { include: { shop: true, items: true } } },
  });
  if (!a) return { error: "Not found", status: 404 as const };
  return {
    ok: true as const,
    assignment: {
      id: a.id,
      status: a.status,
      order: serializeOrder(a.order, { includeOtp: false }),
      earningPaise: a.order.riderEarningPaise,
      distanceKm: a.order.distanceKm,
      paymentMethod: a.order.paymentMethod,
    },
    rider: { fullName: rider.fullName, lastLat: rider.lastLat, lastLng: rider.lastLng, lastSeenAt: rider.lastSeenAt?.toISOString() ?? null },
  };
}

export async function mobileOpsShops() {
  await assertSubadmin();
  const shops = await db.shop.findMany({
    where: { status: { in: ["ACTIVE", "PENDING"] } },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      nameHi: true,
      slug: true,
      status: true,
      isAcceptingOrders: true,
      openOverride: true,
      contactPhone: true,
      addressLine: true,
    },
  });
  return { ok: true as const, shops };
}

export async function mobileOpsShopOpen(body: unknown) {
  const user = await assertSubadmin();
  const data = z.object({ shopId: z.string().min(1), mode: z.enum(["open", "close", "hours"]) }).parse(body);
  await applyStaffShopOpen({ shopId: data.shopId, mode: data.mode, actorId: user.id, actorRole: user.role });
  return { ok: true as const };
}

const OPS_TABS: Record<string, OrderStatus[] | null> = {
  new: ["PLACED", "CANCELLATION_REQUESTED"],
  active: ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP"],
  delivery: ["RIDER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERY_FAILED"],
  all: null,
};

/** Waiting COD orders for the staff popup. Admin and subadmin only. */
export async function staffPendingOrders() {
  await assertSubadmin();
  const where = { status: "PLACED" as const, placedAt: { not: null } };
  const [orders, count] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { placedAt: "asc" },
      take: 20,
      select: {
        id: true,
        orderNo: true,
        totalPaise: true,
        shop: { select: { name: true, nameHi: true } },
        customer: { select: { name: true } },
      },
    }),
    db.order.count({ where }),
  ]);
  return {
    ok: true as const,
    count,
    orders: orders.map((o) => ({
      id: o.id,
      orderNo: o.orderNo,
      totalPaise: o.totalPaise,
      shopName: o.shop.name,
      shopNameHi: o.shop.nameHi,
      customerName: o.customer.name,
    })),
  };
}

export async function mobileOpsHome(tab = "new", page = 1) {
  await assertSubadmin();
  const statuses = Object.hasOwn(OPS_TABS, tab) ? OPS_TABS[tab] : OPS_TABS.new;
  const size = 30;
  const where = { placedAt: { not: null }, ...(statuses ? { status: { in: statuses } } : {}) };
  const [orders, total, counts] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { placedAt: statuses ? "asc" : "desc" },
      skip: (Math.max(1, page) - 1) * size,
      take: size,
      include: { items: true, shop: true, customer: { select: { name: true, phone: true } } },
    }),
    db.order.count({ where }),
    Promise.all(Object.entries(OPS_TABS).map(async ([k, s]) => [k, s ? await db.order.count({ where: { status: { in: s }, placedAt: { not: null } } }) : await db.order.count({ where: { placedAt: { not: null } } })] as const)),
  ]);
  return {
    ok: true as const,
    tab,
    page,
    total,
    counts: Object.fromEntries(counts),
    orders: orders.map((o) => ({
      ...serializeOrder(o, { includeOtp: true }),
      customerName: o.customer.name,
      customerPhone: o.customer.phone,
      shopPhone: o.shop.contactPhone,
    })),
  };
}

export async function mobileOpsAction(body: unknown) {
  const user = await assertSubadmin();
  const data = z.object({
    orderId: z.string().min(1),
    from: z.string().min(1),
    op: z.enum(["accept", "reject", "preparing", "ready", "cancel", "approveCancel", "declineCancel", "pickup", "start", "deliver", "fail"]),
    reason: z.string().max(200).optional(),
    otp: z.string().optional(),
    codCollected: z.boolean().optional(),
  }).parse(body);
  const order = await db.order.findUnique({ where: { id: data.orderId }, include: { rider: { select: { userId: true } } } });
  if (!order) throw new OrderError("not_found");
  if (order.status !== data.from) throw new OrderError("concurrent_update");
  if (["reject", "cancel", "fail"].includes(data.op) && (data.reason ?? "").length < 3) {
    return { error: "Please enter a reason", status: 400 as const };
  }
  const operator = { id: user.id, role: user.role };
  const simple: Partial<Record<typeof data.op, OrderStatus>> = {
    accept: "ACCEPTED",
    reject: "REJECTED",
    preparing: "PREPARING",
    ready: "READY_FOR_PICKUP",
    cancel: "CANCELLED",
  };
  if (simple[data.op]) {
    await transitionOrder(data.orderId, simple[data.op]!, user.role, user.id, { expectedFrom: data.from as OrderStatus, ...(data.reason ? { reason: data.reason } : {}) });
  } else if (data.op === "approveCancel" || data.op === "declineCancel") {
    await resolveCancelRequest(data.orderId, data.op === "approveCancel", user.role, user.id);
  } else {
    if (!order.rider) throw new OrderError("invalid_transition");
    const riderUserId = order.rider.userId;
    if (data.op === "pickup") await confirmPickup(data.orderId, riderUserId, operator);
    else if (data.op === "start") await startDelivery(data.orderId, riderUserId, operator);
    else if (data.op === "fail") await failDelivery(data.orderId, riderUserId, data.reason ?? "Failed", operator);
    else if (data.op === "deliver") {
      const otp = (data.otp ?? "").replace(/\D/g, "");
      if (!/^\d{4,6}$/.test(otp)) throw new OrderError("otp_invalid");
      await completeDelivery(data.orderId, riderUserId, otp, data.codCollected === true, null, operator);
    }
  }
  return { ok: true as const };
}
