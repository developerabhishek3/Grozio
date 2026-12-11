import "server-only";
import { db } from "@/lib/db";
import { createGatewayRefund } from "../payments/gateway";
import { notifyOrder } from "../notify";
import { postRefund } from "./ledger";
import { OrderError, transitionOrder } from "./orders";
import { audit } from "../audit";
import { canTransition } from "../order-state";

/** Pre-delivery cancellations/rejections of prepaid orders are refunded in full automatically. */
export async function autoRefundIfPrepaid(orderId: string, reason: string) {
  const payment = await db.payment.findFirst({ where: { orderId, status: { in: ["CAPTURED", "PARTIALLY_REFUNDED"] } } });
  if (!payment) return;
  const remaining = payment.amountPaise - payment.refundedPaise;
  if (remaining <= 0) return;
  const pending = await db.refund.count({ where: { orderId, status: { in: ["REQUESTED", "APPROVED", "PROCESSING"] } } });
  if (pending) return;
  const refund = await db.refund.create({
    data: { orderId, paymentId: payment.id, amountPaise: remaining, reason, status: "APPROVED", notes: "Automatic refund" },
  });
  await processRefund(refund.id, null);
}

export async function requestRefund(orderId: string, amountPaise: number, reason: string, requestedById: string) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (amountPaise <= 0 || amountPaise > order.totalPaise) throw new OrderError("invalid_amount");
  return db.refund.create({ data: { orderId, amountPaise, reason, requestedById, status: "REQUESTED" } });
}

export async function decideRefund(refundId: string, approve: boolean, adminId: string, opts: { amountPaise?: number; chargeVendor?: boolean; notes?: string; reason?: string }) {
  const r = await db.refund.findUniqueOrThrow({ where: { id: refundId } });
  if (r.status !== "REQUESTED") throw new OrderError("already_decided");
  const updated = await db.refund.update({
    where: { id: refundId },
    data: {
      status: approve ? "APPROVED" : "REJECTED",
      approvedById: adminId,
      amountPaise: opts.amountPaise ?? r.amountPaise,
      chargeVendor: opts.chargeVendor ?? false,
      notes: opts.notes,
      reason: opts.reason ?? r.reason,
    },
  });
  await audit({ actorId: adminId, actorRole: "ADMIN", action: approve ? "refund.approve" : "refund.reject", entity: "refund", entityId: refundId, before: r, after: updated });
  if (approve) await processRefund(refundId, adminId);
}

/** Admin-initiated refund (full or partial) without a prior customer request. */
export async function adminInitiateRefund(orderId: string, adminId: string, amountPaise: number, reason: string, chargeVendor: boolean) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (amountPaise <= 0 || amountPaise > order.totalPaise) throw new OrderError("invalid_amount");
  const refund = await db.refund.create({
    data: { orderId, amountPaise, reason, chargeVendor, requestedById: adminId, approvedById: adminId, status: "APPROVED" },
  });
  await audit({ actorId: adminId, actorRole: "ADMIN", action: "refund.initiate", entity: "refund", entityId: refund.id, after: refund });
  await processRefund(refund.id, adminId);
  return refund;
}

/**
 * Sends the refund to the gateway (online) or records a manual refund (COD).
 * Gateway confirmation (webhook refund.processed) finalises it.
 */
export async function processRefund(refundId: string, actorId: string | null) {
  const refund = await db.refund.findUniqueOrThrow({ where: { id: refundId }, include: { order: true } });
  if (refund.status !== "APPROVED") return;
  const payment = await db.payment.findFirst({
    where: { orderId: refund.orderId, status: { in: ["CAPTURED", "PARTIALLY_REFUNDED"] } },
  });

  const order = refund.order;
  const fullRefund = refund.amountPaise >= order.totalPaise;
  if (fullRefund && canTransition(order.status, "REFUND_INITIATED", actorId ? "ADMIN" : "SYSTEM")) {
    await transitionOrder(order.id, "REFUND_INITIATED", actorId ? "ADMIN" : "SYSTEM", actorId, { note: refund.reason, skipNotify: true });
  }

  if (!payment || !payment.gatewayPaymentId) {
    // COD or unpaid: no gateway refund possible — admin settles manually (e.g. UPI transfer) and records it.
    await db.refund.update({ where: { id: refundId }, data: { status: "PROCESSING", notes: `${refund.notes ?? ""} Manual refund required (no online payment)`.trim() } });
    void notifyOrder(order.id, "refund");
    return;
  }
  const remaining = payment.amountPaise - payment.refundedPaise;
  const amount = Math.min(refund.amountPaise, remaining);
  if (amount <= 0) {
    await db.refund.update({ where: { id: refundId }, data: { status: "FAILED", notes: "Nothing left to refund" } });
    return;
  }
  await db.refund.update({ where: { id: refundId }, data: { status: "PROCESSING", paymentId: payment.id } });
  try {
    const gr = await createGatewayRefund(payment.gatewayPaymentId, amount, { refundId, orderNo: order.orderNo });
    await db.refund.update({ where: { id: refundId }, data: { gatewayRefundId: gr.id } });
    await db.paymentEvent.create({ data: { paymentId: payment.id, type: "refund_requested", source: "admin", payload: gr } });
    if (gr.status === "processed") await markRefundProcessed(gr.id);
    else void notifyOrder(order.id, "refund");
  } catch (e) {
    await db.refund.update({ where: { id: refundId }, data: { status: "FAILED", notes: (e as Error).message.slice(0, 300) } });
    await db.paymentEvent.create({ data: { paymentId: payment.id, type: "refund_failed", source: "admin", payload: { error: (e as Error).message } } });
  }
}

/** Idempotent finalisation, triggered by gateway webhook or synchronous success. */
export async function markRefundProcessed(gatewayRefundId: string) {
  const outcome = await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM refunds WHERE "gatewayRefundId" = ${gatewayRefundId} FOR UPDATE`;
    if (!rows[0]) return null;
    const refund = await tx.refund.findUniqueOrThrow({ where: { id: rows[0].id }, include: { order: true } });
    if (refund.status === "PROCESSED") return null;
    await tx.refund.update({ where: { id: refund.id }, data: { status: "PROCESSED", processedAt: new Date() } });
    if (refund.paymentId) {
      const p = await tx.payment.findUniqueOrThrow({ where: { id: refund.paymentId } });
      const refunded = Math.min(p.amountPaise, p.refundedPaise + refund.amountPaise);
      const status = refunded >= p.amountPaise ? "REFUNDED" : "PARTIALLY_REFUNDED";
      await tx.payment.update({ where: { id: p.id }, data: { refundedPaise: refunded, status } });
      await tx.paymentEvent.create({ data: { paymentId: p.id, type: "refund_processed", fromStatus: p.status, toStatus: status, source: "webhook", payload: { gatewayRefundId, amount: refund.amountPaise } } });
      await tx.order.update({ where: { id: refund.orderId }, data: { paymentStatus: status } });
    }
    await postRefund(tx, refund.orderId, refund.amountPaise, refund.chargeVendor, refund.approvedById ?? undefined);
    return refund;
  });
  if (!outcome) return;
  const order = await db.order.findUniqueOrThrow({ where: { id: outcome.orderId } });
  if (order.status === "REFUND_INITIATED") await transitionOrder(order.id, "REFUNDED", "SYSTEM", null, { note: "Gateway confirmed refund" });
  else void notifyOrder(order.id, "refund");
}

/** Admin marks a manual (COD/UPI) refund as completed with a reference. */
export async function completeManualRefund(refundId: string, adminId: string, reference: string) {
  const refund = await db.refund.findUniqueOrThrow({ where: { id: refundId } });
  if (refund.status !== "PROCESSING" || refund.gatewayRefundId) throw new OrderError("not_manual");
  await db.refund.update({ where: { id: refundId }, data: { gatewayRefundId: `manual:${reference}:${refundId}` } });
  await audit({ actorId: adminId, actorRole: "ADMIN", action: "refund.manual_complete", entity: "refund", entityId: refundId, after: { reference } });
  await markRefundProcessed(`manual:${reference}:${refundId}`);
}

export async function markRefundFailed(gatewayRefundId: string, reason: string) {
  await db.refund.updateMany({ where: { gatewayRefundId, status: { not: "PROCESSED" } }, data: { status: "FAILED", notes: reason } });
}
