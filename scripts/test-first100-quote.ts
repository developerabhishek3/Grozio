import { PrismaClient } from "@prisma/client";
import { buildQuote } from "../src/server/services/quote";

const db = new PrismaClient();

async function main() {
  const shop = await db.shop.findFirst({ where: { slug: "niwari-chopati" } });
  const variant = await db.productVariant.findFirst({ where: { product: { shopId: shop?.id, name: { contains: "Paneer Dosa" } }, active: true } });
  const user = await db.user.findFirst({ where: { role: "CUSTOMER", status: "ACTIVE" } });
  if (!shop || !variant || !user) throw new Error("missing shop/variant/user");
  const drop = { lat: 25.3522, lng: 78.8005 };
  const withCoupon = await buildQuote({
    shopId: shop.id,
    items: [{ variantId: variant.id, qty: 3 }],
    drop,
    couponCode: "FIRST100",
    customerId: user.id,
  });
  const noCoupon = await buildQuote({
    shopId: shop.id,
    items: [{ variantId: variant.id, qty: 3 }],
    drop,
    customerId: user.id,
  });
  if (!withCoupon || !noCoupon) throw new Error("quote failed");
  console.log({
    withCoupon: {
      ok: withCoupon.ok,
      discountPaise: withCoupon.discountPaise,
      totalPaise: withCoupon.totalPaise,
      itemsTotalPaise: withCoupon.itemsTotalPaise,
      coupon: withCoupon.coupon,
    },
    noCoupon: { ok: noCoupon.ok, totalPaise: noCoupon.totalPaise, discountPaise: noCoupon.discountPaise },
  });
  if (withCoupon.discountPaise !== Math.min(10000, withCoupon.itemsTotalPaise)) throw new Error("discount mismatch");
  if (withCoupon.totalPaise !== withCoupon.itemsTotalPaise - withCoupon.discountPaise) throw new Error("total mismatch");
  if (withCoupon.totalPaise < 0) throw new Error("negative total");
  if (noCoupon.discountPaise !== 0) throw new Error("coupon should be optional");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
