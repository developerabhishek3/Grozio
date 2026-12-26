"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { OrderStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { normalizeIndianMobile } from "@/lib/phone";
import { clientIp } from "@/lib/auth/session";
import type { ActionResult } from "@/components/action-form";
import { fdString, runAction } from "@/server/action-utils";
import { assertAdmin } from "@/server/admin";
import { assertSubadmin } from "@/server/subadmin";
import { audit } from "@/server/audit";
import { OrderError, resolveCancelRequest, transitionOrder } from "@/server/services/orders";
import {
  completeDelivery,
  confirmPickup,
  failDelivery,
  offerToRider,
  riderRespond,
  startDelivery,
} from "@/server/services/delivery";

const requiredId = z.string().min(1).max(100);
const orderStatus = z.enum([
  "PENDING_PAYMENT", "PAYMENT_FAILED", "PLACED", "ACCEPTED", "REJECTED", "PREPARING",
  "READY_FOR_PICKUP", "RIDER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERED",
  "DELIVERY_FAILED", "CANCELLATION_REQUESTED", "CANCELLED", "REFUND_INITIATED", "REFUNDED",
]);

function refresh(orderId: string) {
  revalidatePath("/subadmin", "layout");
  revalidatePath("/admin", "layout");
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/vendor", "layout");
  revalidatePath("/delivery", "layout");
}

async function log(user: { id: string; role: string }, action: string, entity: string, entityId: string, after: unknown) {
  await audit({ actorId: user.id, actorRole: user.role, action, entity, entityId, after, ip: await clientIp() });
}

export async function addSubadmin(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, log: adminLog } = await assertAdmin();
    const name = z.string().trim().min(2, "Enter the subadmin's name").max(80).parse(fdString(fd, "name") ?? "");
    const phone = normalizeIndianMobile(fdString(fd, "phone") ?? "");
    if (!phone) return { ok: false, error: "Enter a valid 10-digit mobile number" };
    if (env.adminPhones.includes(phone)) return { ok: false, error: "This number belongs to a Super Admin" };

    const result = await db.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { phone }, include: { vendorProfile: true, deliveryProfile: true } });
      if (!existing) {
        const created = await tx.user.create({ data: { phone, name, role: "SUBADMIN" } });
        return { id: created.id };
      }
      if (existing.role === "SUBADMIN") return { error: "This number is already a subadmin" };
      if (existing.status !== "ACTIVE") return { error: "This account is blocked" };
      if (existing.role !== "CUSTOMER" || existing.vendorProfile || existing.deliveryProfile)
        return { error: "Use a separate mobile number. This number belongs to an existing vendor, delivery partner, or admin." };
      const changed = await tx.user.updateMany({
        where: { id: existing.id, role: "CUSTOMER", status: "ACTIVE" },
        data: { role: "SUBADMIN", name },
      });
      if (changed.count !== 1) return { error: "This account just changed. Please try again." };
      await tx.session.updateMany({ where: { userId: existing.id, revokedAt: null }, data: { revokedAt: new Date() } });
      return { id: existing.id };
    });
    if (!result.id) return { ok: false, error: result.error };
    await adminLog("subadmin.add", "user", result.id, undefined, { name, phone, addedBy: user.id });
    revalidatePath("/admin/subadmins");
    return { ok: true, message: "Subadmin added. They can now log in with this mobile number." };
  });
}

export async function removeSubadmin(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { log: adminLog } = await assertAdmin();
    const userId = requiredId.parse(fdString(fd, "userId"));
    const removed = await db.$transaction(async (tx) => {
      const changed = await tx.user.updateMany({ where: { id: userId, role: "SUBADMIN" }, data: { role: "CUSTOMER" } });
      if (changed.count !== 1) return false;
      await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      return true;
    });
    if (!removed) return { ok: false, error: "Subadmin not found" };
    await adminLog("subadmin.remove", "user", userId);
    revalidatePath("/admin/subadmins");
    return { ok: true, message: "Subadmin access removed" };
  });
}

export async function subadminOrderAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertSubadmin();
    const orderId = requiredId.parse(fdString(fd, "orderId"));
    const from = orderStatus.parse(fdString(fd, "from")) as OrderStatus;
    const op = z.enum([
      "accept", "reject", "preparing", "ready", "cancel", "approveCancel", "declineCancel",
      "pickup", "start", "deliver", "fail",
    ]).parse(fdString(fd, "op"));
    const reason = z.string().max(200).parse(fdString(fd, "reason") ?? "");
    const note = z.string().max(500).parse(fdString(fd, "note") ?? "");
    const order = await db.order.findUnique({ where: { id: orderId }, include: { rider: { select: { userId: true } } } });
    if (!order) throw new OrderError("not_found");
    if (order.status !== from) throw new OrderError("concurrent_update");
    if (["reject", "cancel", "fail"].includes(op) && reason.length < 3)
      return { ok: false, error: "Please enter a reason / कृपया कारण लिखें" };

    const operator = { id: user.id, role: user.role };
    const simple: Partial<Record<typeof op, OrderStatus>> = {
      accept: "ACCEPTED",
      reject: "REJECTED",
      preparing: "PREPARING",
      ready: "READY_FOR_PICKUP",
      cancel: "CANCELLED",
    };

    if (simple[op]) {
      if (op === "cancel" && from === "CANCELLATION_REQUESTED") throw new OrderError("invalid_transition");
      await transitionOrder(orderId, simple[op]!, user.role, user.id, {
        expectedFrom: from,
        ...(reason ? { reason } : {}),
      });
    } else if (op === "approveCancel" || op === "declineCancel") {
      await resolveCancelRequest(orderId, op === "approveCancel", user.role, user.id);
    } else {
      if (!order.rider) throw new OrderError("invalid_transition");
      const riderUserId = order.rider.userId;
      if (op === "pickup") await confirmPickup(orderId, riderUserId, operator);
      else if (op === "start") await startDelivery(orderId, riderUserId, operator);
      else if (op === "fail") await failDelivery(orderId, riderUserId, reason, operator);
      else if (op === "deliver") {
        const otp = (fdString(fd, "otp") ?? "").replace(/\D/g, "");
        if (!/^\d{4,6}$/.test(otp)) throw new OrderError("otp_invalid");
        await completeDelivery(orderId, riderUserId, otp, fd.get("codCollected") === "on", null, operator);
      }
    }

    await log(user, `order.${op}`, "order", orderId, { from, reason: reason || undefined, note: note || undefined });
    refresh(orderId);
    return { ok: true, message: "Order updated / ऑर्डर अपडेट हो गया" };
  });
}

export async function logVendorCall(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertSubadmin();
    const orderId = requiredId.parse(fdString(fd, "orderId"));
    const outcome = z.enum(["CONFIRMED", "PREPARING", "READY", "UNAVAILABLE", "NO_ANSWER", "OTHER"]).parse(fdString(fd, "outcome"));
    const note = z.string().max(500).parse(fdString(fd, "note") ?? "");
    const order = await db.order.findUnique({ where: { id: orderId }, select: { id: true } });
    if (!order) throw new OrderError("not_found");
    await log(user, "order.vendor_call", "order", orderId, { outcome, note });
    revalidatePath(`/subadmin/orders/${orderId}`);
    return { ok: true, message: "Call saved / कॉल सेव हो गई" };
  });
}

export async function subadminRiderAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertSubadmin();
    const orderId = requiredId.parse(fdString(fd, "orderId"));
    const op = z.enum(["assign", "confirm", "unassign"]).parse(fdString(fd, "op"));
    const order = await db.order.findUnique({ where: { id: orderId } });
    if (!order) throw new OrderError("not_found");
    if (!["ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "RIDER_ASSIGNED"].includes(order.status))
      throw new OrderError("not_assignable");

    let riderId = fdString(fd, "riderId");
    if (op === "assign") {
      riderId = requiredId.parse(riderId);
      const rider = await db.deliveryProfile.findFirst({
        where: { id: riderId, verificationStatus: "VERIFIED", active: true, user: { status: "ACTIVE" } },
      });
      if (!rider) throw new OrderError("rider_not_verified");
      await offerToRider(orderId, rider.id, "MANUAL", user.id);
    } else if (op === "confirm") {
      const assignmentId = requiredId.parse(fdString(fd, "assignmentId"));
      const a = await db.deliveryAssignment.findFirst({
        where: { id: assignmentId, orderId, status: "OFFERED" },
        include: { rider: { include: { user: { select: { status: true } } } } },
      });
      if (!a) throw new OrderError("offer_closed");
      if (!a.rider.active || a.rider.verificationStatus !== "VERIFIED" || a.rider.user.status !== "ACTIVE")
        throw new OrderError("rider_not_verified");
      riderId = a.riderId;
      await riderRespond(a.id, a.rider.userId, true);
    } else {
      await db.$transaction(async (tx) => {
        const current = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
        if (!["ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "RIDER_ASSIGNED"].includes(current.status))
          throw new OrderError("not_assignable");
        await tx.deliveryAssignment.updateMany({
          where: { orderId, status: { in: ["OFFERED", "ACCEPTED"] } },
          data: { status: "CANCELLED", respondedAt: new Date() },
        });
        await tx.order.update({ where: { id: orderId }, data: { riderId: null } });
        if (current.status === "RIDER_ASSIGNED")
          await transitionOrder(orderId, "READY_FOR_PICKUP", user.role, user.id, { note: "Rider unassigned" }, tx);
      });
    }
    await log(user, `order.rider_${op}`, "order", orderId, { riderId: riderId ?? order.riderId });
    refresh(orderId);
    return { ok: true, message: op === "assign" ? "Offer sent to delivery partner" : "Delivery updated" };
  });
}

export async function updateVendorContact(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertSubadmin();
    const shopId = requiredId.parse(fdString(fd, "shopId"));
    const phone = normalizeIndianMobile(fdString(fd, "phone") ?? "");
    if (!phone) return { ok: false, error: "Enter a valid 10-digit mobile number / सही मोबाइल नंबर लिखें" };
    const shop = await db.shop.findUnique({ where: { id: shopId }, select: { contactPhone: true } });
    if (!shop) throw new OrderError("not_found");
    await db.$transaction(async (tx) => {
      await tx.shop.update({ where: { id: shopId }, data: { contactPhone: phone } });
      await audit({
        actorId: user.id,
        actorRole: user.role,
        action: "shop.contact_update",
        entity: "shop",
        entityId: shopId,
        before: { contactPhone: shop.contactPhone },
        after: { contactPhone: phone },
      }, tx);
    });
    revalidatePath("/subadmin", "layout");
    revalidatePath(`/admin/shops/${shopId}`);
    return { ok: true, message: "Contact saved / संपर्क सेव हो गया" };
  });
}

export async function subadminToggleShop(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertSubadmin();
    const shopId = requiredId.parse(fdString(fd, "shopId"));
    const accepting = z.enum(["true", "false"]).parse(fdString(fd, "accepting")) === "true";
    const shop = await db.shop.findUnique({ where: { id: shopId }, select: { slug: true, isAcceptingOrders: true } });
    if (!shop) throw new OrderError("not_found");
    await db.shop.update({ where: { id: shopId }, data: { isAcceptingOrders: accepting } });
    await audit({
      actorId: user.id,
      actorRole: user.role,
      action: accepting ? "shop.resume" : "shop.pause",
      entity: "shop",
      entityId: shopId,
      before: { isAcceptingOrders: shop.isAcceptingOrders },
      after: { isAcceptingOrders: accepting },
    });
    revalidatePath("/subadmin", "layout");
    revalidatePath(`/shops/${shop.slug}`);
    revalidatePath("/vendor", "layout");
    return { ok: true, message: "Saved / सेव हो गया" };
  });
}
