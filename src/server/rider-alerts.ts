import "server-only";
import { db } from "@/lib/db";
import { assertRider } from "./rider";

/** Waiting OFFERED assignments for the signed-in rider only. */
export async function riderPendingOffers() {
  const { rider } = await assertRider();
  const where = { riderId: rider.id, status: "OFFERED" as const };
  const [offers, count] = await Promise.all([
    db.deliveryAssignment.findMany({
      where,
      orderBy: { offeredAt: "asc" },
      take: 20,
      select: {
        id: true,
        order: {
          select: {
            id: true,
            orderNo: true,
            totalPaise: true,
            riderEarningPaise: true,
            addressSnapshot: true,
            shop: { select: { name: true, nameHi: true } },
          },
        },
      },
    }),
    db.deliveryAssignment.count({ where }),
  ]);
  return {
    ok: true as const,
    count,
    offers: offers.map((a) => ({
      id: a.id,
      orderId: a.order.id,
      orderNo: a.order.orderNo,
      totalPaise: a.order.totalPaise,
      earningPaise: a.order.riderEarningPaise,
      shopName: a.order.shop.name,
      shopNameHi: a.order.shop.nameHi,
      locality: (a.order.addressSnapshot as { locality?: string | null }).locality ?? null,
    })),
  };
}
