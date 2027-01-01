/**
 * Concurrent FIRST100 redemption check against the local database.
 * Uses the same row-locked redeem path as checkout, then restores the campaign.
 */
import { PrismaClient } from "@prisma/client";
import { redeemCouponAtomically } from "../src/server/launch-offer";
import { LAUNCH_OFFER_CODE, LAUNCH_OFFER_USAGE_LIMIT } from "../src/lib/launch-offer";

const db = new PrismaClient();
const stamp = Date.now().toString().slice(-8);

async function main() {
  const coupon = await db.coupon.findUnique({ where: { code: LAUNCH_OFFER_CODE } });
  if (!coupon) throw new Error("FIRST100 is not configured");
  if (coupon.usedCount !== 0) throw new Error(`Refusing to run: FIRST100 already has usedCount=${coupon.usedCount}`);

  const users = await Promise.all(
    Array.from({ length: LAUNCH_OFFER_USAGE_LIMIT + 1 }, (_, i) =>
      db.user.create({
        data: {
          phone: `9197${stamp}${String(i).padStart(2, "0")}`,
          name: `Cap tester ${i}`,
          role: "CUSTOMER",
        },
      }),
    ),
  );

  try {
    const results = await Promise.all(
      users.map((user, i) =>
        db.$transaction((tx) =>
          redeemCouponAtomically(tx, {
            couponId: coupon.id,
            userId: user.id,
            orderId: `first100-cap-${stamp}-${i}`,
            amountPaise: 10000,
          }),
        ),
      ),
    );

    const won = results.filter((r) => r.ok).length;
    const lost = results.filter((r) => !r.ok);
    const saved = await db.coupon.findUniqueOrThrow({ where: { id: coupon.id } });
    const redemptions = await db.couponRedemption.count({ where: { couponId: coupon.id, reversed: false } });
    const dup = await db.$transaction((tx) =>
      redeemCouponAtomically(tx, {
        couponId: coupon.id,
        userId: users[0]!.id,
        orderId: `first100-cap-${stamp}-dup`,
        amountPaise: 10000,
      }),
    );

    if (
      won !== LAUNCH_OFFER_USAGE_LIMIT ||
      saved.usedCount !== LAUNCH_OFFER_USAGE_LIMIT ||
      redemptions !== LAUNCH_OFFER_USAGE_LIMIT ||
      saved.active !== false ||
      saved.autoExpired !== true ||
      lost.length !== 1 ||
      dup.ok
    ) {
      throw new Error(
        `concurrency failed: won=${won} usedCount=${saved.usedCount} redemptions=${redemptions} active=${saved.active} autoExpired=${saved.autoExpired} lost=${lost.length} dupOk=${dup.ok}`,
      );
    }
    console.log(
      `FIRST100 concurrency ok: ${won} redemptions, 41st rejected (${lost[0] && !lost[0].ok ? lost[0].code : "?"}), duplicate user blocked, auto-expired`,
    );
  } finally {
    await db.couponRedemption.deleteMany({ where: { couponId: coupon.id, orderId: { startsWith: `first100-cap-${stamp}` } } });
    await db.coupon.update({
      where: { id: coupon.id },
      data: { usedCount: 0, active: true, autoExpired: false },
    });
    await db.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
