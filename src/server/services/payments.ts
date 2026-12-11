import "server-only";
import type { Payment } from "@prisma/client";
import { db } from "@/lib/db";
import { notifyOrder } from "../notify";
import { afterTransition, OrderError, reserveStock, transitionOrder } from "./orders";
import { postGatewayFee } from "./ledger";

export type CapturedInfo = {
  gatewayOrderId: string;
  gatewayPaymentId: string;
  amountPaise: number;
  method?: string | null;
  feePaise?: number | null;
  source: "verify" | "webhook" | "mock" | "reconcile";
  raw?: unknown;
};

type ConfirmOutcome = "confirmed" | "duplicate" | "refund_required" | "amount_mismatch" | "unknown_order";

/**
 * Idempotent: safe to call from the checkout callback, webhooks (including duplicates) and
 * reconciliation jobs in any order. Uses SELECT … FOR UPDATE on the payment row.
 */
export async function confirmCapturedPayment(info: CapturedInfo): Promise<{ outcome: ConfirmOutcome; orderId?: string }> {
  const result = await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Payment[]>`SELECT * FROM payments WHERE "gatewayOrderId" = ${info.gatewayOrderId} FOR UPDATE`;
    const payment = rows[0];
    if (!payment) return { outcome: "unknown_order" as const };

    if (["CAPTURED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(payment.status)) {
      await tx.paymentEvent.create({
        data: { paymentId: payment.id, type: "duplicate_capture_ignored", source: info.source, payload: { paymentId: info.gatewayPaymentId } },
      });
      return { outcome: "duplicate" as const, orderId: payment.orderId };
    }
    if (info.amountPaise !== payment.amountPaise) {
      await tx.paymentEvent.create({
        data: { paymentId: payment.id, type: "amount_mismatch", source: info.source, payload: { expected: payment.amountPaise, got: info.amountPaise } },
      });
      return { outcome: "amount_mismatch" as const, orderId: payment.orderId };
    }

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "CAPTURED",
        gatewayPaymentId: info.gatewayPaymentId,
        method: info.method ?? payment.method,
        gatewayFeePaise: info.feePaise ?? null,
        gatewayResponse: info.raw ? JSON.parse(JSON.stringify(info.raw)) : undefined,
        errorCode: null,
        errorDescription: null,
      },
    });
    await tx.paymentEvent.create({
      data: { paymentId: payment.id, type: "captured", fromStatus: payment.status, toStatus: "CAPTURED", source: info.source, payload: info.raw ? JSON.parse(JSON.stringify(info.raw)) : undefined },
    });
    await tx.order.update({ where: { id: payment.orderId }, data: { paymentStatus: "CAPTURED" } });
    if (info.feePaise) await postGatewayFee(tx, payment.orderId, info.feePaise);

    const order = await tx.order.findUniqueOrThrow({ where: { id: payment.orderId }, include: { items: true } });
    if (order.status !== "PENDING_PAYMENT" && order.status !== "PAYMENT_FAILED") {
      // Order was cancelled/expired before money arrived: it must be refunded.
      return { outcome: "refund_required" as const, orderId: order.id };
    }

    // Payment succeeded — now confirm the order, which requires stock to still be available.
    try {
      await tx.$executeRaw`SAVEPOINT reserve_stock`;
      await reserveStock(tx, order.id, order.items.map((i) => ({ variantId: i.variantId, qty: i.qty })));
      await tx.$executeRaw`RELEASE SAVEPOINT reserve_stock`;
    } catch (e) {
      if (!(e instanceof OrderError)) throw e;
      await tx.$executeRaw`ROLLBACK TO SAVEPOINT reserve_stock`;
      await transitionOrder(order.id, "CANCELLED", "SYSTEM", null, { reason: "Items went out of stock before payment completed" }, tx);
      return { outcome: "refund_required" as const, orderId: order.id, from: order.status, cancelled: true };
    }
    await transitionOrder(order.id, "PLACED", "SYSTEM", null, { note: `Payment confirmed via ${info.source}` }, tx);
    return { outcome: "confirmed" as const, orderId: order.id, from: order.status };
  });

  if (result.outcome === "confirmed" && result.orderId) {
    await afterTransition(result.orderId, result.from!, "PLACED");
  }
  if (result.outcome === "refund_required" && result.orderId) {
    if ("cancelled" in result && result.cancelled) void notifyOrder(result.orderId, "cancelled", "Items went out of stock");
    const { autoRefundIfPrepaid } = await import("./refunds");
    await autoRefundIfPrepaid(result.orderId, "Payment received for an order that could not be fulfilled");
  }
  return { outcome: result.outcome, orderId: result.orderId };
}

export async function markPaymentFailed(gatewayOrderId: string, info: { gatewayPaymentId?: string; code?: string; description?: string; source: string; raw?: unknown }) {
  const payment = await db.payment.findUnique({ where: { gatewayOrderId } });
  if (!payment) return;
  if (["CAPTURED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(payment.status)) return; // a later success already won
  await db.payment.update({
    where: { id: payment.id },
    data: {
      status: "FAILED",
      errorCode: info.code ?? null,
      errorDescription: info.description?.slice(0, 300) ?? null,
      events: {
        create: { type: "failed", fromStatus: payment.status, toStatus: "FAILED", source: info.source, payload: info.raw ? JSON.parse(JSON.stringify(info.raw)) : undefined },
      },
    },
  });
  await db.order.update({ where: { id: payment.orderId }, data: { paymentStatus: "FAILED" } });
  const order = await db.order.findUniqueOrThrow({ where: { id: payment.orderId } });
  if (order.status === "PENDING_PAYMENT") {
    await transitionOrder(order.id, "PAYMENT_FAILED", "SYSTEM", null, { note: info.description ?? "Payment failed" });
  }
}
