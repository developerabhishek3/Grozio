import "server-only";
import { randomInt } from "node:crypto";
import type { OrderStatus, PaymentMethod, Prisma } from "@prisma/client";
import { db, type Tx } from "@/lib/db";
import { istParts } from "@/lib/time";
import { canTransition, type Actor } from "../order-state";
import { getSettings } from "../settings";
import { notifyOrder, type OrderEvent } from "../notify";
import { riderEarning } from "../pricing";
import { buildQuote, type CartLineInput, type Quote } from "./quote";
import { createGatewayOrder, providerName } from "../payments/gateway";
import { ordersAreOpen } from "@/lib/order-window";

export class OrderError extends Error {
  code: string;
  constructor(code: string, message?: string) {
    super(message ?? code);
    this.code = code;
  }
}

const STATUS_EVENT: Partial<Record<OrderStatus, OrderEvent>> = {
  PLACED: "new",
  ACCEPTED: "accepted",
  REJECTED: "rejected",
  PREPARING: "preparing",
  READY_FOR_PICKUP: "ready",
  RIDER_ASSIGNED: "rider_assigned",
  PICKED_UP: "picked_up",
  OUT_FOR_DELIVERY: "out_for_delivery",
  DELIVERED: "delivered",
  DELIVERY_FAILED: "delivery_failed",
  PAYMENT_FAILED: "payment_failed",
  CANCELLATION_REQUESTED: "cancel_requested",
  CANCELLED: "cancelled",
  REFUND_INITIATED: "refund",
  REFUNDED: "refund",
};

async function nextOrderNo(tx: Tx): Promise<string> {
  const p = istParts();
  const day = `${p.yy}${p.mm}${p.dd}`;
  const seq = await tx.orderSequence.upsert({
    where: { day },
    create: { day, counter: 1 },
    update: { counter: { increment: 1 } },
  });
  return `${day}${String(seq.counter).padStart(4, "0")}`;
}

/** Atomically decrements stock; fails the whole transaction if any line is short. */
async function reserveStock(tx: Tx, orderId: string, items: { variantId: string; qty: number }[]) {
  for (const it of items) {
    const res = await tx.productVariant.updateMany({
      where: { id: it.variantId, stock: { gte: it.qty } },
      data: { stock: { decrement: it.qty } },
    });
    if (res.count !== 1) throw new OrderError("out_of_stock");
    await tx.inventoryMovement.create({ data: { variantId: it.variantId, delta: -it.qty, reason: "ORDER", orderId } });
  }
}

async function releaseStock(tx: Tx, orderId: string) {
  const items = await tx.orderItem.findMany({ where: { orderId } });
  for (const it of items) {
    await tx.productVariant.update({ where: { id: it.variantId }, data: { stock: { increment: it.qty } } });
    await tx.inventoryMovement.create({ data: { variantId: it.variantId, delta: it.qty, reason: "ORDER_RELEASE", orderId } });
  }
}

async function reverseIncentives(tx: Tx, order: { id: string; customerId: string; couponId: string | null; promoCreditPaise: number }) {
  if (order.couponId) {
    const r = await tx.couponRedemption.updateMany({ where: { orderId: order.id, reversed: false }, data: { reversed: true } });
    if (r.count) await tx.coupon.update({ where: { id: order.couponId }, data: { usedCount: { decrement: 1 } } });
  }
  if (order.promoCreditPaise > 0) {
    await tx.user.update({ where: { id: order.customerId }, data: { promoCreditPaise: { increment: order.promoCreditPaise } } });
  }
}

export type PlaceOrderInput = {
  shopId: string;
  items: CartLineInput[];
  addressId: string;
  paymentMethod: PaymentMethod;
  couponCode?: string | null;
  usePromoCredit?: boolean;
  instructions?: string | null;
  idempotencyKey: string;
};

export type PlaceOrderResult = {
  orderId: string;
  orderNo: string;
  status: OrderStatus;
  payment?: { provider: string; gatewayOrderId: string; amountPaise: number };
  reused: boolean;
};

/** PRD §7.1 order creation — every price, fee and discount is recomputed server-side. */
export async function placeOrder(customerId: string, input: PlaceOrderInput): Promise<PlaceOrderResult> {
  const existing = await db.order.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: { payments: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (existing) {
    if (existing.customerId !== customerId) throw new OrderError("idempotency_conflict");
    const p = existing.payments[0];
    return {
      orderId: existing.id,
      orderNo: existing.orderNo,
      status: existing.status,
      payment: p?.gatewayOrderId ? { provider: p.provider, gatewayOrderId: p.gatewayOrderId, amountPaise: p.amountPaise } : undefined,
      reused: true,
    };
  }

  if (input.paymentMethod !== "COD") throw new OrderError("cod_only");
  if (!ordersAreOpen()) throw new OrderError("orders_not_open");

  const [settings, address] = await Promise.all([
    getSettings(),
    db.address.findFirst({ where: { id: input.addressId, userId: customerId, deletedAt: null } }),
  ]);
  if (!address) throw new OrderError("invalid_address");

  const quote = await buildQuote({
    shopId: input.shopId,
    items: input.items,
    drop: { lat: address.lat, lng: address.lng },
    couponCode: input.couponCode,
    customerId,
    usePromoCredit: input.usePromoCredit,
    settings,
  });
  if (!quote) throw new OrderError("shop_not_found");
  assertQuoteOk(quote);
  const delivery = quote.delivery;
  if (!delivery?.serviceable) throw new OrderError("not_serviceable");

  const shop = await db.shop.findUniqueOrThrow({ where: { id: input.shopId } });
  const sellable = quote.lines.filter((l) => l.qty > 0);
  const isCod = input.paymentMethod === "COD";
  const now = new Date();
  const timeoutSec = shop.acceptanceTimeoutSec || settings.operations.defaultAcceptanceTimeoutSec;

  const order = await db.$transaction(async (tx) => {
    const orderNo = await nextOrderNo(tx);
    const created = await tx.order.create({
      data: {
        orderNo,
        idempotencyKey: input.idempotencyKey,
        customerId,
        shopId: shop.id,
        status: isCod ? "PLACED" : "PENDING_PAYMENT",
        paymentMethod: input.paymentMethod,
        paymentStatus: isCod ? "PENDING" : "CREATED",
        addressId: address.id,
        addressSnapshot: {
          contactName: address.contactName,
          contactPhone: address.contactPhone,
          house: address.house,
          locality: address.locality,
          road: address.road,
          landmark: address.landmark,
          ward: address.ward,
          city: address.city,
          district: address.district,
          state: address.state,
          pinCode: address.pinCode,
          label: address.label,
        },
        dropLat: address.lat,
        dropLng: address.lng,
        distanceKm: delivery.distanceKm,
        instructions: input.instructions?.slice(0, 300) || address.instructions,
        itemsTotalPaise: quote.itemsTotalPaise,
        mrpTotalPaise: quote.mrpTotalPaise,
        discountPaise: quote.discountPaise,
        promoCreditPaise: quote.promoCreditPaise,
        deliveryFeePaise: quote.deliveryFeePaise,
        taxPaise: quote.taxPaise,
        totalPaise: quote.totalPaise,
        commissionBps: shop.commissionBps,
        commissionPaise: quote.commissionPaise,
        vendorPayablePaise: quote.vendorPayablePaise,
        riderEarningPaise: riderEarning(settings, delivery.distanceKm),
        couponId: quote.coupon?.id,
        couponCode: quote.coupon?.code,
        deliveryOtp: String(randomInt(1000, 10000)),
        etaMinutes: delivery.etaMinutes,
        placedAt: isCod ? now : null,
        acceptDeadline: isCod ? new Date(now.getTime() + timeoutSec * 1000) : null,
        items: {
          create: sellable.map((l) => ({
            productId: l.productId,
            variantId: l.variantId,
            nameSnapshot: l.name,
            nameHiSnapshot: l.nameHi,
            variantLabel: l.variantLabel,
            unitPricePaise: l.unitPricePaise,
            mrpPaise: l.mrpPaise,
            taxRateBps: l.taxRateBps,
            qty: l.qty,
            lineTotalPaise: l.lineTotalPaise,
          })),
        },
        history: {
          create: {
            toStatus: isCod ? "PLACED" : "PENDING_PAYMENT",
            actorId: customerId,
            actorRole: "CUSTOMER",
            note: isCod ? "Cash on delivery selected" : "Awaiting online payment",
          },
        },
      },
    });

    if (isCod) await reserveStock(tx, created.id, sellable);

    if (quote.coupon) {
      const bumped = await tx.coupon.updateMany({
        where: { id: quote.coupon.id, OR: [{ usageLimit: null }, { usedCount: { lt: db.coupon.fields.usageLimit } }] },
        data: { usedCount: { increment: 1 } },
      });
      if (bumped.count !== 1) throw new OrderError("coupon_limit");
      await tx.couponRedemption.create({
        data: { couponId: quote.coupon.id, userId: customerId, orderId: created.id, amountPaise: quote.discountPaise },
      });
    }
    if (quote.promoCreditPaise > 0) {
      const dec = await tx.user.updateMany({
        where: { id: customerId, promoCreditPaise: { gte: quote.promoCreditPaise } },
        data: { promoCreditPaise: { decrement: quote.promoCreditPaise } },
      });
      if (dec.count !== 1) throw new OrderError("promo_credit_changed");
    }

    await tx.payment.create({
      data: {
        orderId: created.id,
        provider: isCod ? "cod" : providerName(),
        method: isCod ? "cod" : null,
        amountPaise: quote.totalPaise,
        status: isCod ? "PENDING" : "CREATED",
        events: { create: { type: "created", toStatus: isCod ? "PENDING" : "CREATED", source: "checkout" } },
      },
    });
    return created;
  });

  if (isCod) {
    void notifyOrder(order.id, "new");
    return { orderId: order.id, orderNo: order.orderNo, status: order.status, reused: false };
  }

  // Online: create the gateway order outside the DB transaction.
  const payment = await db.payment.findFirstOrThrow({ where: { orderId: order.id } });
  try {
    const go = await createGatewayOrder(order.totalPaise, order.orderNo, { orderId: order.id, orderNo: order.orderNo });
    await db.payment.update({
      where: { id: payment.id },
      data: {
        gatewayOrderId: go.id,
        status: "PENDING",
        events: { create: { type: "gateway_order_created", fromStatus: "CREATED", toStatus: "PENDING", source: "checkout", payload: go } },
      },
    });
    await db.order.update({ where: { id: order.id }, data: { paymentStatus: "PENDING" } });
    return {
      orderId: order.id,
      orderNo: order.orderNo,
      status: order.status,
      payment: { provider: payment.provider, gatewayOrderId: go.id, amountPaise: order.totalPaise },
      reused: false,
    };
  } catch (e) {
    await db.payment.update({
      where: { id: payment.id },
      data: {
        status: "FAILED",
        errorDescription: (e as Error).message.slice(0, 300),
        events: { create: { type: "gateway_order_failed", fromStatus: "CREATED", toStatus: "FAILED", source: "checkout" } },
      },
    });
    await transitionOrder(order.id, "CANCELLED", "SYSTEM", null, { note: "Payment gateway unavailable" });
    throw new OrderError("gateway_unavailable");
  }
}

function assertQuoteOk(q: Quote) {
  if (!q.gate.orderable) throw new OrderError(`shop_${q.gate.reason}`);
  if (q.lines.some((l) => l.issue)) throw new OrderError("cart_changed");
  if (q.lines.every((l) => l.qty === 0)) throw new OrderError("empty_cart");
  if (q.belowMinOrderByPaise > 0) throw new OrderError("below_min_order");
  if (q.couponIssue) throw new OrderError(`coupon_${q.couponIssue}`);
}

type TransitionOpts = { note?: string; reason?: string; skipNotify?: boolean; expectedFrom?: OrderStatus };

/**
 * The only way an order's status changes. Enforces the state machine and uses a conditional
 * update on the current status so concurrent actors cannot both win.
 */
export async function transitionOrder(
  orderId: string,
  to: OrderStatus,
  actor: Actor,
  actorId: string | null,
  opts: TransitionOpts = {},
  outerTx?: Tx,
): Promise<void> {
  const run = async (tx: Tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw new OrderError("not_found");
    if (opts.expectedFrom && order.status !== opts.expectedFrom) throw new OrderError("concurrent_update");
    if (!canTransition(order.status, to, actor)) throw new OrderError("invalid_transition", `${order.status} → ${to} not allowed for ${actor}`);

    const now = new Date();
    const data: Prisma.OrderUpdateManyMutationInput = { status: to };
    if (to === "ACCEPTED") data.acceptedAt = order.acceptedAt ?? now;
    if (to === "READY_FOR_PICKUP") data.readyAt = now;
    if (to === "PICKED_UP") data.pickedUpAt = now;
    if (to === "DELIVERED") data.deliveredAt = now;
    if (to === "REJECTED") data.rejectReason = opts.reason ?? null;
    if (to === "DELIVERY_FAILED") data.failReason = opts.reason ?? null;
    if (to === "CANCELLED") {
      data.cancelledAt = now;
      data.cancelReason = opts.reason ?? opts.note ?? null;
    }
    if (to === "CANCELLATION_REQUESTED") {
      data.statusBeforeCancelRequest = order.status;
      data.cancelReason = opts.reason ?? null;
    }
    if (to === "PLACED") {
      data.placedAt = now;
      const shop = await tx.shop.findUniqueOrThrow({ where: { id: order.shopId } });
      data.acceptDeadline = new Date(now.getTime() + shop.acceptanceTimeoutSec * 1000);
    }

    const res = await tx.order.updateMany({ where: { id: orderId, status: order.status }, data });
    if (res.count !== 1) throw new OrderError("concurrent_update");
    await tx.orderStatusHistory.create({
      data: { orderId, fromStatus: order.status, toStatus: to, actorId, actorRole: actor, note: opts.note ?? opts.reason },
    });

    // Undo stock/incentives when an order that had reserved stock ends before delivery.
    if ((to === "CANCELLED" || to === "REJECTED") && order.placedAt) {
      await releaseStock(tx, orderId);
    }
    // PAYMENT_FAILED keeps the coupon reserved because the customer may retry payment.
    if (to === "CANCELLED" || to === "REJECTED") {
      await reverseIncentives(tx, order);
      await tx.deliveryAssignment.updateMany({
        where: { orderId, status: { in: ["OFFERED", "ACCEPTED"] } },
        data: { status: "CANCELLED", respondedAt: now },
      });
    }
    if (to === "CANCELLED" && order.paymentMethod === "COD") {
      await tx.payment.updateMany({ where: { orderId, status: "PENDING" }, data: { status: "CANCELLED" } });
      await tx.order.update({ where: { id: orderId }, data: { paymentStatus: "CANCELLED" } });
    }
    return order;
  };

  const before = outerTx ? await run(outerTx) : await db.$transaction(run);

  if (!outerTx) await afterTransition(orderId, before.status, to, opts);
}

/** Side effects that must run after commit (notifications, refunds, rider assignment). */
export async function afterTransition(orderId: string, from: OrderStatus, to: OrderStatus, opts: TransitionOpts = {}) {
  const ev = STATUS_EVENT[to];
  if (ev && !opts.skipNotify) void notifyOrder(orderId, ev, opts.reason);

  if (to === "CANCELLED" || to === "REJECTED") {
    const { autoRefundIfPrepaid } = await import("./refunds");
    await autoRefundIfPrepaid(orderId, to === "REJECTED" ? "Order rejected" : opts.reason ?? "Order cancelled");
  }
  if (to === "ACCEPTED") {
    const settings = await getSettings();
    if (settings.operations.autoAssignRiders) {
      const { autoAssignRider } = await import("./delivery");
      void autoAssignRider(orderId).catch((e) => console.error("[auto-assign]", e));
    }
  }
  if (to === "READY_FOR_PICKUP") {
    const { promoteIfRiderAccepted } = await import("./delivery");
    await promoteIfRiderAccepted(orderId);
  }
  void from;
}

export async function customerCancel(orderId: string, customerId: string, reason: string) {
  const order = await db.order.findUnique({ where: { id: orderId } });
  if (!order || order.customerId !== customerId) throw new OrderError("not_found");
  const { customerCancelMode } = await import("../order-state");
  const mode = customerCancelMode(order.status);
  if (mode === "direct") return transitionOrder(orderId, "CANCELLED", "CUSTOMER", customerId, { reason });
  if (mode === "request") return transitionOrder(orderId, "CANCELLATION_REQUESTED", "CUSTOMER", customerId, { reason });
  throw new OrderError("cannot_cancel");
}

/** Subadmin/admin decision on a pending cancellation request. */
export async function resolveCancelRequest(orderId: string, approve: boolean, actor: "SUBADMIN" | "ADMIN", actorId: string) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (order.status !== "CANCELLATION_REQUESTED") throw new OrderError("invalid_transition");
  if (approve) return transitionOrder(orderId, "CANCELLED", actor, actorId, { reason: order.cancelReason ?? "Cancellation approved" });
  const back = order.statusBeforeCancelRequest === "PREPARING" ? "PREPARING" : "ACCEPTED";
  return transitionOrder(orderId, back, actor, actorId, { note: "Cancellation request declined" });
}

/** Admin edits before dispatch (instructions/address details) — always audited. */
export async function adminEditOrder(orderId: string, adminId: string, patch: { instructions?: string; landmark?: string; contactPhone?: string }) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (["PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED", "REFUNDED"].includes(order.status))
    throw new OrderError("already_dispatched");
  const snapshot = { ...(order.addressSnapshot as Record<string, unknown>) };
  if (patch.landmark !== undefined) snapshot.landmark = patch.landmark;
  if (patch.contactPhone !== undefined) snapshot.contactPhone = patch.contactPhone;
  const { audit } = await import("../audit");
  await db.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: orderId },
      data: { instructions: patch.instructions ?? order.instructions, addressSnapshot: snapshot as Prisma.InputJsonValue },
    });
    await audit(
      { actorId: adminId, actorRole: "ADMIN", action: "order.edit", entity: "order", entityId: orderId, before: { instructions: order.instructions, address: order.addressSnapshot }, after: { instructions: patch.instructions, address: snapshot } },
      tx,
    );
  });
}

export { reserveStock, releaseStock };
