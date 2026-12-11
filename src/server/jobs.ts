import "server-only";
import { db } from "@/lib/db";
import { getSettings } from "./settings";
import { notifyOrder } from "./notify";
import { transitionOrder } from "./services/orders";
import { autoAssignRider } from "./services/delivery";
import { confirmCapturedPayment } from "./services/payments";
import { fetchGatewayOrderPayments, isMock } from "./payments/gateway";

/** Runs every minute from a managed scheduler (see /api/cron/tick). Each step is independent. */
export async function runScheduledJobs() {
  const settings = await getSettings();
  const now = new Date();
  const report: Record<string, number> = {};
  const step = async (name: string, fn: () => Promise<number>) => {
    try {
      report[name] = await fn();
    } catch (e) {
      console.error(`[jobs] ${name} failed`, e);
      report[name] = -1;
    }
  };

  // 1. Vendor acceptance timeout → alert vendor + Super Admin.
  await step("acceptanceAlerts", async () => {
    const overdue = await db.order.findMany({
      where: { status: "PLACED", acceptDeadline: { lt: now }, adminAlertedAt: null },
      select: { id: true },
    });
    for (const o of overdue) {
      await db.order.update({ where: { id: o.id }, data: { adminAlertedAt: now } });
      await notifyOrder(o.id, "unaccepted_alert");
    }
    return overdue.length;
  });

  // 2. Still unaccepted after the grace period → cancel (and auto-refund if prepaid).
  await step("acceptanceAutoCancel", async () => {
    const cutoff = new Date(now.getTime() - settings.operations.autoCancelAfterSec * 1000);
    const stale = await db.order.findMany({ where: { status: "PLACED", acceptDeadline: { lt: cutoff } }, select: { id: true } });
    for (const o of stale) {
      await transitionOrder(o.id, "CANCELLED", "SYSTEM", null, { reason: "Shop did not accept the order in time" }).catch(() => {});
    }
    return stale.length;
  });

  // 3. Rider offers that weren't answered → expire and try the next rider.
  await step("riderOfferTimeout", async () => {
    const cutoff = new Date(now.getTime() - settings.operations.riderOfferTimeoutSec * 1000);
    const expired = await db.deliveryAssignment.findMany({ where: { status: "OFFERED", offeredAt: { lt: cutoff } } });
    for (const a of expired) {
      await db.deliveryAssignment.update({ where: { id: a.id }, data: { status: "DECLINED", declineReason: "No response", respondedAt: now } });
      if (settings.operations.autoAssignRiders) await autoAssignRider(a.orderId).catch(() => null);
    }
    return expired.length;
  });

  // 4. Orders needing a rider when auto-assignment is enabled.
  await step("autoAssign", async () => {
    if (!settings.operations.autoAssignRiders) return 0;
    const orders = await db.order.findMany({
      where: {
        status: { in: ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP"] },
        riderId: null,
        assignments: { none: { status: { in: ["OFFERED", "ACCEPTED", "PICKED_UP"] } } },
      },
      select: { id: true },
      take: 50,
    });
    let n = 0;
    for (const o of orders) if (await autoAssignRider(o.id).catch(() => null)) n++;
    return n;
  });

  // 5. Abandoned online payments: reconcile with the gateway, then expire.
  await step("pendingPayments", async () => {
    const cutoff = new Date(now.getTime() - settings.operations.pendingPaymentExpiryMin * 60_000);
    const pending = await db.order.findMany({
      where: { status: { in: ["PENDING_PAYMENT", "PAYMENT_FAILED"] }, createdAt: { lt: cutoff } },
      include: { payments: true },
      take: 100,
    });
    for (const o of pending) {
      const p = o.payments.find((x) => x.gatewayOrderId);
      if (p?.gatewayOrderId && !isMock() && p.provider === "razorpay") {
        try {
          const { items } = await fetchGatewayOrderPayments(p.gatewayOrderId);
          const captured = items.find((i) => i.status === "captured");
          if (captured) {
            await confirmCapturedPayment({
              gatewayOrderId: p.gatewayOrderId,
              gatewayPaymentId: captured.id,
              amountPaise: captured.amount,
              method: captured.method,
              feePaise: captured.fee,
              source: "reconcile",
              raw: captured,
            });
            continue;
          }
        } catch (e) {
          console.error("[jobs] reconcile failed", o.id, e);
          continue; // don't cancel if we couldn't confirm with the gateway
        }
      }
      await transitionOrder(o.id, "CANCELLED", "SYSTEM", null, { reason: "Payment not completed in time" }).catch(() => {});
    }
    return pending.length;
  });

  // 6. Riders who stopped sending heartbeats are taken offline.
  await step("staleRiders", async () => {
    const r = await db.deliveryProfile.updateMany({
      where: { isOnline: true, lastSeenAt: { lt: new Date(now.getTime() - 2 * 3600_000) } },
      data: { isOnline: false },
    });
    return r.count;
  });

  return report;
}
