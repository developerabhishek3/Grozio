import "server-only";
import type { LedgerAccount, LedgerType } from "@prisma/client";
import { db, type Tx } from "@/lib/db";

type Entry = {
  account: LedgerAccount;
  type: LedgerType;
  amountPaise: number;
  orderId?: string;
  shopId?: string;
  riderId?: string;
  payoutId?: string;
  memo?: string;
  createdById?: string;
};

async function post(tx: Tx, entries: Entry[]) {
  const nonZero = entries.filter((e) => e.amountPaise !== 0);
  if (nonZero.length) await tx.ledgerEntry.createMany({ data: nonZero });
}

/**
 * Called once, inside the delivery-completion transaction. Represents (PRD §6.5):
 * vendor payable = item value − commission; platform keeps commission + delivery fee and
 * funds coupons, promo credit and rider pay; COD cash is a liability held by the rider.
 */
export async function postDeliveredOrder(tx: Tx, orderId: string) {
  const o = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
  if (o.settledAt) return;
  const already = await tx.ledgerEntry.count({ where: { orderId, type: "VENDOR_PAYABLE" } });
  if (already) return;
  const entries: Entry[] = [
    { account: "PLATFORM", type: "ORDER_GMV", amountPaise: 0, orderId, memo: `GMV ${o.itemsTotalPaise}` },
    { account: "VENDOR", type: "VENDOR_PAYABLE", amountPaise: o.vendorPayablePaise, orderId, shopId: o.shopId, memo: `Order ${o.orderNo}` },
    { account: "PLATFORM", type: "COMMISSION", amountPaise: o.commissionPaise, orderId, shopId: o.shopId, memo: `${o.commissionBps / 100}% of ${o.itemsTotalPaise}` },
    { account: "PLATFORM", type: "DELIVERY_FEE", amountPaise: o.deliveryFeePaise, orderId },
    { account: "PLATFORM", type: "COUPON_DISCOUNT", amountPaise: -(o.discountPaise + o.promoCreditPaise), orderId, memo: o.couponCode ?? undefined },
  ];
  if (o.riderId) {
    entries.push(
      { account: "RIDER", type: "RIDER_EARNING", amountPaise: o.riderEarningPaise, orderId, riderId: o.riderId },
      { account: "PLATFORM", type: "RIDER_EARNING", amountPaise: -o.riderEarningPaise, orderId, riderId: o.riderId },
    );
    if (o.paymentMethod === "COD") {
      entries.push({ account: "RIDER", type: "COD_COLLECTED", amountPaise: -(o.codCollectedPaise ?? o.totalPaise), orderId, riderId: o.riderId, memo: "Cash held by rider" });
    }
  }
  await post(tx, entries.filter((e) => e.type !== "ORDER_GMV"));
  await tx.order.update({ where: { id: orderId }, data: { settledAt: new Date() } });
}

export async function postGatewayFee(tx: Tx, orderId: string, feePaise: number) {
  await post(tx, [{ account: "PLATFORM", type: "GATEWAY_FEE", amountPaise: -feePaise, orderId }]);
}

/** Refunds of delivered orders affect P&L; refunds of undelivered orders never created payables. */
export async function postRefund(tx: Tx, orderId: string, amountPaise: number, chargeVendor: boolean, by?: string) {
  const o = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
  if (!o.settledAt) return;
  const entries: Entry[] = [{ account: "PLATFORM", type: "REFUND", amountPaise: -amountPaise, orderId, createdById: by }];
  if (chargeVendor) {
    const adj = Math.min(amountPaise, o.vendorPayablePaise);
    entries.push(
      { account: "VENDOR", type: "VENDOR_REFUND_ADJUSTMENT", amountPaise: -adj, orderId, shopId: o.shopId, createdById: by },
      { account: "PLATFORM", type: "VENDOR_REFUND_ADJUSTMENT", amountPaise: adj, orderId, shopId: o.shopId, createdById: by },
    );
  }
  await post(tx, entries);
}

export async function postPayout(tx: Tx, payout: { id: string; party: "VENDOR" | "RIDER"; shopId: string | null; riderId: string | null; amountPaise: number }, by: string) {
  await post(tx, [
    {
      account: payout.party,
      type: "PAYOUT",
      amountPaise: -payout.amountPaise,
      shopId: payout.shopId ?? undefined,
      riderId: payout.riderId ?? undefined,
      payoutId: payout.id,
      createdById: by,
    },
  ]);
}

export async function postCodDeposit(tx: Tx, riderId: string, amountPaise: number, by: string, memo?: string) {
  await post(tx, [{ account: "RIDER", type: "COD_DEPOSITED", amountPaise, riderId, createdById: by, memo }]);
}

export async function postRiderIncentive(tx: Tx, riderId: string, amountPaise: number, by: string, memo?: string) {
  await post(tx, [
    { account: "RIDER", type: "RIDER_INCENTIVE", amountPaise, riderId, createdById: by, memo },
    { account: "PLATFORM", type: "RIDER_INCENTIVE", amountPaise: -amountPaise, riderId, createdById: by, memo },
  ]);
}

export async function vendorBalance(shopId: string) {
  const rows = await db.ledgerEntry.groupBy({
    by: ["type"],
    where: { account: "VENDOR", shopId },
    _sum: { amountPaise: true },
  });
  const by = Object.fromEntries(rows.map((r) => [r.type, r._sum.amountPaise ?? 0])) as Partial<Record<LedgerType, number>>;
  const balance = Object.values(by).reduce((s, v) => s + (v ?? 0), 0);
  return {
    payable: by.VENDOR_PAYABLE ?? 0,
    refundAdjustments: by.VENDOR_REFUND_ADJUSTMENT ?? 0,
    paidOut: -(by.PAYOUT ?? 0),
    adjustments: by.ADJUSTMENT ?? 0,
    balance,
  };
}

export async function riderBalance(riderId: string) {
  const rows = await db.ledgerEntry.groupBy({
    by: ["type"],
    where: { account: "RIDER", riderId },
    _sum: { amountPaise: true },
  });
  const by = Object.fromEntries(rows.map((r) => [r.type, r._sum.amountPaise ?? 0])) as Partial<Record<LedgerType, number>>;
  const earnings = (by.RIDER_EARNING ?? 0) + (by.RIDER_INCENTIVE ?? 0);
  const codHeldRaw = -((by.COD_COLLECTED ?? 0) + (by.COD_DEPOSITED ?? 0));
  const paidOutRaw = -(by.PAYOUT ?? 0);
  const codHeld = codHeldRaw === 0 ? 0 : codHeldRaw;
  const paidOut = paidOutRaw === 0 ? 0 : paidOutRaw;
  return { earnings, codHeld, paidOut, balance: earnings - paidOut - codHeld };
}
