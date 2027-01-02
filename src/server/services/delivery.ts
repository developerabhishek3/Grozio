import "server-only";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { haversineKm } from "@/lib/geo";
import { publish } from "../realtime";
import { notifyUser } from "../notify";
import { pushToRiders } from "../push";
import { getSettings } from "../settings";
import { postDeliveredOrder } from "./ledger";
import { OrderError, transitionOrder } from "./orders";

const ASSIGNABLE = ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP"] as const;
const MAX_ACTIVE_PER_RIDER = 2;
const MAX_OTP_ATTEMPTS = 5;

async function activeLoad(riderId: string) {
  return db.deliveryAssignment.count({ where: { riderId, status: { in: ["OFFERED", "ACCEPTED", "PICKED_UP"] } } });
}

export async function offerToRider(orderId: string, riderId: string, mode: "MANUAL" | "AUTO", assignedBy: string | null) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { shop: true } });
  if (!(ASSIGNABLE as readonly string[]).includes(order.status)) throw new OrderError("not_assignable");
  const rider = await db.deliveryProfile.findUniqueOrThrow({ where: { id: riderId }, include: { user: { select: { lang: true } } } });
  if (rider.verificationStatus !== "VERIFIED" || !rider.active) throw new OrderError("rider_not_verified");

  const assignment = await db.$transaction(async (tx) => {
    const open = await tx.deliveryAssignment.findFirst({ where: { orderId, status: { in: ["OFFERED", "ACCEPTED", "PICKED_UP"] } } });
    if (open) {
      if (mode === "AUTO") throw new OrderError("already_assigned");
      // Manual reassignment by Super Admin replaces the previous offer.
      await tx.deliveryAssignment.update({ where: { id: open.id }, data: { status: "CANCELLED", respondedAt: new Date() } });
      if (order.riderId) await tx.order.update({ where: { id: orderId }, data: { riderId: null } });
    }
    return tx.deliveryAssignment.create({ data: { orderId, riderId, mode, assignedBy } });
  });

  const locality = (order.addressSnapshot as { locality?: string }).locality ?? "";
  const link = `/delivery/assignments/${orderId}`;
  const lang = rider.user.lang === "hi" ? "hi" : "en";
  await notifyUser(rider.userId, "assignment.offered", `New delivery · #${order.orderNo}`, `${order.shop.name} → ${locality}`, link, orderId);
  await publish({ type: "assignment.offered", userIds: [rider.userId], orderId, sound: true, title: `#${order.orderNo}` });
  // Reaches the assigned rider whose app is closed. Tapping opens that assignment.
  void pushToRiders([
    {
      userId: rider.userId,
      payload: {
        title: lang === "hi" ? `नई डिलीवरी · #${order.orderNo}` : `New delivery · #${order.orderNo}`,
        body: `${lang === "hi" ? order.shop.nameHi || order.shop.name : order.shop.name} → ${locality}`,
        link,
        tag: orderId,
        action: lang === "hi" ? "ऑर्डर खोलें" : "Open order",
      },
    },
  ]);
  return assignment;
}

/** PRD §5.4 automatic assignment: nearest online, verified rider with spare capacity. */
export async function autoAssignRider(orderId: string): Promise<string | null> {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { shop: true, assignments: true } });
  if (!(ASSIGNABLE as readonly string[]).includes(order.status)) return null;
  if (order.assignments.some((a) => ["OFFERED", "ACCEPTED", "PICKED_UP"].includes(a.status))) return null;
  const declined = new Set(order.assignments.filter((a) => a.status === "DECLINED").map((a) => a.riderId));

  const riders = await db.deliveryProfile.findMany({
    where: { isOnline: true, active: true, verificationStatus: "VERIFIED", townId: order.shop.townId, user: { status: "ACTIVE" } },
  });
  const ranked = [];
  for (const r of riders) {
    if (declined.has(r.id)) continue;
    const load = await activeLoad(r.id);
    if (load >= MAX_ACTIVE_PER_RIDER) continue;
    const d = r.lastLat != null && r.lastLng != null ? haversineKm(r.lastLat, r.lastLng, order.shop.lat, order.shop.lng) : 99;
    ranked.push({ r, score: d + load * 1.5 });
  }
  ranked.sort((a, b) => a.score - b.score);
  const pick = ranked[0]?.r;
  if (!pick) return null;
  await offerToRider(orderId, pick.id, "AUTO", null);
  return pick.id;
}

export async function riderRespond(assignmentId: string, riderUserId: string, accept: boolean, reason?: string) {
  const a = await db.deliveryAssignment.findUniqueOrThrow({ where: { id: assignmentId }, include: { rider: true, order: true } });
  if (a.rider.userId !== riderUserId) throw new OrderError("forbidden");
  if (a.status !== "OFFERED") throw new OrderError("offer_closed");

  if (!accept) {
    await db.deliveryAssignment.update({ where: { id: a.id }, data: { status: "DECLINED", declineReason: reason, respondedAt: new Date() } });
    const settings = await getSettings();
    if (a.mode === "AUTO" && settings.operations.autoAssignRiders) await autoAssignRider(a.orderId);
    return;
  }
  await db.$transaction(async (tx) => {
    const ok = await tx.deliveryAssignment.updateMany({ where: { id: a.id, status: "OFFERED" }, data: { status: "ACCEPTED", respondedAt: new Date() } });
    if (ok.count !== 1) throw new OrderError("offer_closed");
    await tx.order.update({ where: { id: a.orderId }, data: { riderId: a.riderId } });
  });
  await promoteIfRiderAccepted(a.orderId);
}

/** When the order is ready and a rider has accepted, the order moves to RIDER_ASSIGNED. */
export async function promoteIfRiderAccepted(orderId: string) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (order.status !== "READY_FOR_PICKUP" || !order.riderId) {
    if (order.status === "READY_FOR_PICKUP" && !order.riderId) {
      const settings = await getSettings();
      if (settings.operations.autoAssignRiders) await autoAssignRider(orderId);
    }
    return;
  }
  const accepted = await db.deliveryAssignment.findFirst({ where: { orderId, riderId: order.riderId, status: "ACCEPTED" } });
  if (accepted) await transitionOrder(orderId, "RIDER_ASSIGNED", "SYSTEM", null, { note: "Delivery partner accepted" });
}

async function riderAssignment(orderId: string, riderUserId: string) {
  const a = await db.deliveryAssignment.findFirst({
    where: { orderId, rider: { userId: riderUserId }, status: { in: ["ACCEPTED", "PICKED_UP"] } },
    include: { rider: true },
  });
  if (!a) throw new OrderError("forbidden");
  return a;
}

/** A subadmin or Super Admin updating delivery after speaking with the rider. */
export type DeliveryOperator = { id: string; role: "SUBADMIN" | "ADMIN" };

export async function confirmPickup(orderId: string, riderUserId: string, operator?: DeliveryOperator) {
  const a = await riderAssignment(orderId, riderUserId);
  await transitionOrder(orderId, "PICKED_UP", operator?.role ?? "DELIVERY", operator?.id ?? riderUserId);
  await db.deliveryAssignment.update({ where: { id: a.id }, data: { status: "PICKED_UP", pickedUpAt: new Date() } });
}

export async function startDelivery(orderId: string, riderUserId: string, operator?: DeliveryOperator) {
  await riderAssignment(orderId, riderUserId);
  await transitionOrder(orderId, "OUT_FOR_DELIVERY", operator?.role ?? "DELIVERY", operator?.id ?? riderUserId);
}

/** PRD: an order can be marked delivered only after the customer's OTP is verified. */
export async function completeDelivery(orderId: string, riderUserId: string, otp: string, codCollected: boolean, proofPhotoKey?: string | null, operator?: DeliveryOperator) {
  const a = await riderAssignment(orderId, riderUserId);
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (order.status !== "OUT_FOR_DELIVERY") throw new OrderError("invalid_transition");
  if (order.otpAttempts >= MAX_OTP_ATTEMPTS) throw new OrderError("otp_locked");
  const good = otp.length === order.deliveryOtp.length && timingSafeEqual(Buffer.from(otp), Buffer.from(order.deliveryOtp));
  if (!good) {
    await db.order.update({ where: { id: orderId }, data: { otpAttempts: { increment: 1 } } });
    throw new OrderError("otp_invalid");
  }
  if (order.paymentMethod === "COD" && !codCollected) throw new OrderError("cod_not_confirmed");

  await db.$transaction(async (tx) => {
    if (order.paymentMethod === "COD") {
      await tx.order.update({ where: { id: orderId }, data: { codCollectedPaise: order.totalPaise, paymentStatus: "CAPTURED" } });
      const p = await tx.payment.findFirst({ where: { orderId, provider: "cod" } });
      if (p) {
        await tx.payment.update({ where: { id: p.id }, data: { status: "CAPTURED" } });
        await tx.paymentEvent.create({ data: { paymentId: p.id, type: "cod_collected", fromStatus: p.status, toStatus: "CAPTURED", source: "rider", payload: { riderId: a.riderId, amount: order.totalPaise } } });
      }
    }
    await transitionOrder(orderId, "DELIVERED", operator?.role ?? "DELIVERY", operator?.id ?? riderUserId, { note: "OTP verified" }, tx);
    await tx.deliveryAssignment.update({ where: { id: a.id }, data: { status: "COMPLETED", completedAt: new Date(), proofPhotoKey: proofPhotoKey ?? null } });
    await tx.product.updateMany({ where: { id: { in: (await tx.orderItem.findMany({ where: { orderId }, select: { productId: true } })).map((i) => i.productId) } }, data: { soldCount: { increment: 1 } } });
    await postDeliveredOrder(tx, orderId);
  });
  const { afterTransition } = await import("./orders");
  await afterTransition(orderId, "OUT_FOR_DELIVERY", "DELIVERED");
  await creditReferralIfFirstOrder(order.customerId);
}

export async function failDelivery(orderId: string, riderUserId: string, reason: string, operator?: DeliveryOperator) {
  const a = await riderAssignment(orderId, riderUserId);
  await transitionOrder(orderId, "DELIVERY_FAILED", operator?.role ?? "DELIVERY", operator?.id ?? riderUserId, { reason });
  await db.deliveryAssignment.update({ where: { id: a.id }, data: { status: "FAILED", failReason: reason, completedAt: new Date() } });
}

export async function recordLocation(riderUserId: string, lat: number, lng: number, accuracyM?: number) {
  const rider = await db.deliveryProfile.findUnique({ where: { userId: riderUserId } });
  if (!rider) throw new OrderError("forbidden");
  // A rider can carry more than one order, and every customer should see them move.
  const active = await db.deliveryAssignment.findMany({
    where: { riderId: rider.id, status: { in: ["ACCEPTED", "PICKED_UP"] } },
    include: { order: { select: { id: true, customerId: true, status: true } } },
  });
  await db.deliveryProfile.update({ where: { id: rider.id }, data: { lastLat: lat, lastLng: lng, lastSeenAt: new Date() } });
  for (const a of active) {
    await db.deliveryTracking.create({ data: { assignmentId: a.id, riderId: rider.id, lat, lng, accuracyM } });
    // Fan out as soon as the rider is on an active job (to shop or to customer).
    await publish({ type: "rider.location", userIds: [a.order.customerId], orderId: a.order.id });
  }
}

async function creditReferralIfFirstOrder(customerId: string) {
  const settings = await getSettings();
  if (!settings.referral.enabled) return;
  const user = await db.user.findUnique({ where: { id: customerId } });
  if (!user?.referredById) return;
  const delivered = await db.order.count({ where: { customerId, status: "DELIVERED" } });
  if (delivered !== 1) return;
  await db.$transaction([
    db.user.update({ where: { id: customerId }, data: { promoCreditPaise: { increment: settings.referral.refereeCreditPaise } } }),
    db.user.update({ where: { id: user.referredById }, data: { promoCreditPaise: { increment: settings.referral.referrerCreditPaise } } }),
  ]);
}
