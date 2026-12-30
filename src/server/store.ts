import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import type { Shop } from "@prisma/client";
import { db } from "@/lib/db";
import { REMOVED_SHOP_SLUGS } from "@/lib/removed-shops";
import { LOC_COOKIE, parseLocation, type SavedLocation } from "@/lib/location";
import { getSettings } from "./settings";
import { quoteDelivery, type DeliveryQuote } from "./pricing";
import { shopGate, type ShopGate } from "./shop-availability";

export const getStoreLocation = cache(async (): Promise<SavedLocation | null> => {
  const fromHeader = parseLocation((await headers()).get("x-loc") ?? undefined);
  if (fromHeader) return fromHeader;
  return parseLocation((await cookies()).get(LOC_COOKIE)?.value);
});

export const getDefaultTown = cache(async () => db.town.findFirst({ where: { active: true }, orderBy: { createdAt: "asc" } }));

export const getActiveZones = cache(async () => {
  const town = await getDefaultTown();
  if (!town) return [];
  return db.serviceZone.findMany({ where: { townId: town.id, active: true }, orderBy: { name: "asc" } });
});

export type ShopView = Shop & { gate: ShopGate; delivery: DeliveryQuote | null };

/** Active shops annotated with orderability and delivery quote for the customer's pinned location. */
export const getShopsForLocation = cache(async (): Promise<ShopView[]> => {
  const [settings, loc, zones, town] = await Promise.all([getSettings(), getStoreLocation(), getActiveZones(), getDefaultTown()]);
  if (!town) return [];
  const shops = await db.shop.findMany({
    where: {
      status: "ACTIVE",
      slug: { notIn: [...REMOVED_SHOP_SLUGS] },
      townId: town.id,
      products: { some: { active: true, adminDisabled: false, category: { active: true } } },
    },
    orderBy: [{ featured: "desc" }, { ratingAvg: "desc" }],
  });
  return shops
    .map((s) => ({ ...s, gate: shopGate(s, settings), delivery: loc ? quoteDelivery(settings, s, loc, zones, s.minOrderPaise) : null }))
    .sort((a, b) => Number(b.gate.orderable) - Number(a.gate.orderable) || Number(b.delivery?.serviceable ?? 0) - Number(a.delivery?.serviceable ?? 0));
});

export function shopRef(s: Pick<Shop, "id" | "name" | "nameHi" | "slug">) {
  return { shopId: s.id, shopName: s.name, shopNameHi: s.nameHi, shopSlug: s.slug };
}
