import "server-only";
import { db, type Tx } from "@/lib/db";
import {
  LAUNCH_OFFER_CODE,
  launchOfferPublicState,
  type LaunchOfferPublicState,
} from "@/lib/launch-offer";

export async function getPublicLaunchOffer(now = new Date()): Promise<{ state: LaunchOfferPublicState }> {
  const coupon = await db.coupon.findUnique({
    where: { code: LAUNCH_OFFER_CODE },
    select: { active: true, autoExpired: true, startsAt: true, endsAt: true, usedCount: true, usageLimit: true },
  });
  return { state: launchOfferPublicState(coupon, now) };
}

export async function getAdminLaunchOffer() {
  const coupon = await db.coupon.findUnique({ where: { code: LAUNCH_OFFER_CODE } });
  if (!coupon) return null;
  const [redeemed, expenditure, orders] = await Promise.all([
    db.couponRedemption.count({ where: { couponId: coupon.id, reversed: false } }),
    db.couponRedemption.aggregate({ where: { couponId: coupon.id, reversed: false }, _sum: { amountPaise: true } }),
    db.order.findMany({
      where: { couponCode: LAUNCH_OFFER_CODE },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        orderNo: true,
        status: true,
        discountPaise: true,
        totalPaise: true,
        createdAt: true,
        customer: { select: { name: true, phone: true } },
      },
    }),
  ]);
  const remaining = coupon.usageLimit == null ? null : Math.max(0, coupon.usageLimit - redeemed);
  const campaignExpired =
    coupon.autoExpired ||
    coupon.endsAt < new Date() ||
    (coupon.usageLimit != null && redeemed >= coupon.usageLimit);
  return {
    coupon,
    redeemed,
    remaining,
    expenditurePaise: expenditure._sum.amountPaise ?? 0,
    campaignExpired,
    orders,
  };
}

export type RedeemCouponResult = { ok: true } | { ok: false; code: string };

/**
 * Serializes coupon redemptions with a row lock so simultaneous checkouts cannot
 * exceed usageLimit or per-user limits.
 */
export async function redeemCouponAtomically(
  tx: Tx,
  args: { couponId: string; userId: string; orderId: string; amountPaise: number },
): Promise<RedeemCouponResult> {
  await tx.$queryRaw`SELECT id FROM coupons WHERE id = ${args.couponId} FOR UPDATE`;
  const coupon = await tx.coupon.findUnique({ where: { id: args.couponId } });
  const launch = coupon?.code === LAUNCH_OFFER_CODE;
  if (launch && coupon) {
    const prior = await tx.couponRedemption.count({ where: { couponId: coupon.id, userId: args.userId } });
    if (prior >= 1) return { ok: false, code: "coupon_already_used" };
  }
  if (!coupon || !coupon.active) return { ok: false, code: launch ? "launch_offer_ended" : "coupon_invalid" };
  const now = new Date();
  if (coupon.startsAt > now || coupon.endsAt < now) return { ok: false, code: launch ? "launch_offer_ended" : "coupon_expired" };
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
    return { ok: false, code: launch ? "launch_offer_ended" : "coupon_limit" };
  }
  const userUses = await tx.couponRedemption.count({
    where: launch
      ? { couponId: coupon.id, userId: args.userId }
      : { couponId: coupon.id, userId: args.userId, reversed: false },
  });
  const perUserLimit = launch ? 1 : coupon.perUserLimit;
  if (userUses >= perUserLimit) return { ok: false, code: launch ? "coupon_already_used" : "coupon_limit" };

  const nextCount = coupon.usedCount + 1;
  const hitCap = coupon.usageLimit != null && nextCount >= coupon.usageLimit;
  await tx.coupon.update({
    where: { id: coupon.id },
    data: {
      usedCount: nextCount,
      ...(hitCap && launch ? { active: false, autoExpired: true } : {}),
    },
  });
  await tx.couponRedemption.create({
    data: {
      couponId: coupon.id,
      userId: args.userId,
      orderId: args.orderId,
      amountPaise: args.amountPaise,
    },
  });
  return { ok: true };
}

export async function restoreLaunchOfferIfSlotFreed(tx: Tx, couponId: string) {
  const coupon = await tx.coupon.findUnique({ where: { id: couponId } });
  if (!coupon || coupon.code !== LAUNCH_OFFER_CODE || !coupon.autoExpired) return;
  const now = new Date();
  if (coupon.startsAt > now || coupon.endsAt < now) return;
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) return;
  await tx.coupon.update({
    where: { id: coupon.id },
    data: { active: true, autoExpired: false },
  });
}
