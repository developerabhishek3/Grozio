import "server-only";
import type { ShopOpenOverride } from "@prisma/client";
import { db } from "@/lib/db";
import { isRemovedShop } from "@/lib/removed-shops";
import { audit } from "@/server/audit";
import { OrderError } from "@/server/services/orders";

export type StaffShopOpenMode = "open" | "close" | "hours";

export async function applyStaffShopOpen(opts: {
  shopId: string;
  mode: StaffShopOpenMode;
  actorId: string;
  actorRole: string;
}) {
  const shop = await db.shop.findUnique({
    where: { id: opts.shopId },
    select: { id: true, slug: true, status: true, isAcceptingOrders: true, openOverride: true },
  });
  if (!shop) throw new OrderError("not_found");
  if (isRemovedShop(shop.slug) && opts.mode !== "close") throw new OrderError("shop_inactive");
  if (opts.mode === "open" && shop.status !== "ACTIVE") {
    throw new OrderError("shop_inactive");
  }

  const next: { isAcceptingOrders: boolean; openOverride: ShopOpenOverride } =
    opts.mode === "open"
      ? { isAcceptingOrders: true, openOverride: "OPEN" }
      : opts.mode === "close"
        ? { isAcceptingOrders: false, openOverride: "CLOSED" }
        : { isAcceptingOrders: true, openOverride: "AUTO" };

  await db.shop.update({ where: { id: shop.id }, data: next });
  await audit({
    actorId: opts.actorId,
    actorRole: opts.actorRole,
    action: opts.mode === "open" ? "shop.open" : opts.mode === "close" ? "shop.close" : "shop.hours",
    entity: "shop",
    entityId: shop.id,
    before: { isAcceptingOrders: shop.isAcceptingOrders, openOverride: shop.openOverride },
    after: next,
  });
  return shop;
}
