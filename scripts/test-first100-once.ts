import { PrismaClient } from "@prisma/client";
import { buildQuote } from "../src/server/services/quote";
import { redeemCouponAtomically } from "../src/server/launch-offer";

const db = new PrismaClient();

async function main() {
  const coupon = await db.coupon.findUniqueOrThrow({ where: { code: "FIRST100" } });
  const shop = await db.shop.findFirstOrThrow({ where: { slug: "niwari-chopati" } });
  const variant = await db.productVariant.findFirstOrThrow({
    where: { product: { shopId: shop.id, name: { contains: "Paneer Dosa" } }, active: true },
  });
  const user = await db.user.create({
    data: { phone: `9196${Date.now().toString().slice(-8)}`, name: "FIRST100 once tester", role: "CUSTOMER" },
  });
  const drop = { lat: 25.3522, lng: 78.8005 };
  const items = [{ variantId: variant.id, qty: 3 }];

  try {
    const first = await buildQuote({ shopId: shop.id, items, drop, couponCode: "FIRST100", customerId: user.id });
    if (!first?.coupon || first.discountPaise !== 10000) throw new Error("first apply should succeed");

    await db.$transaction((tx) =>
      redeemCouponAtomically(tx, {
        couponId: coupon.id,
        userId: user.id,
        orderId: `once-${user.id}`,
        amountPaise: first.discountPaise,
      }),
    );

    const second = await buildQuote({ shopId: shop.id, items, drop, couponCode: "FIRST100", customerId: user.id });
    if (second?.coupon || second?.couponIssue !== "already_used" || second.discountPaise !== 0) {
      throw new Error(`second apply should be blocked, got ${JSON.stringify({ issue: second?.couponIssue, discount: second?.discountPaise })}`);
    }

    const reuse = await db.$transaction((tx) =>
      redeemCouponAtomically(tx, {
        couponId: coupon.id,
        userId: user.id,
        orderId: `once-${user.id}-2`,
        amountPaise: 10000,
      }),
    );
    if (reuse.ok || reuse.code !== "coupon_already_used") throw new Error("second redeem should fail");

    await db.couponRedemption.updateMany({ where: { userId: user.id }, data: { reversed: true } });
    const afterCancel = await buildQuote({ shopId: shop.id, items, drop, couponCode: "FIRST100", customerId: user.id });
    if (afterCancel?.couponIssue !== "already_used") throw new Error("cancelled FIRST100 use must still block reuse");

    await db.coupon.update({ where: { id: coupon.id }, data: { active: false, autoExpired: true } });
    const afterEnd = await buildQuote({ shopId: shop.id, items, drop, couponCode: "FIRST100", customerId: user.id });
    if (afterEnd?.couponIssue !== "expired" || !afterEnd.couponWaived || afterEnd.discountPaise !== 0 || afterEnd.coupon) {
      throw new Error("ended FIRST100 must waive the coupon and charge the regular amount");
    }

    console.log("FIRST100 one-time use ok: second apply blocked with already_used");
  } finally {
    await db.couponRedemption.deleteMany({ where: { userId: user.id } });
    await db.coupon.update({
      where: { id: coupon.id },
      data: { usedCount: 0, active: true, autoExpired: false },
    });
    await db.user.delete({ where: { id: user.id } });
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
