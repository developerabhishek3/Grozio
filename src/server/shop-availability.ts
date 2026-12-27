import type { Shop, ShopType } from "@prisma/client";
import { PLATFORM_SHOP_SLUG } from "@/lib/platform-stock";
import { isRemovedShop } from "@/lib/removed-shops";
import { istParts } from "@/lib/time";
import { CHOPATI_SLUG, isChopatiLive } from "@/lib/chopati";
import { isOpenAt } from "./pricing";
import type { PlatformSettings } from "./settings-defaults";

export const FOOD_TYPES: ShopType[] = ["SWEETS", "RESTAURANT", "BAKERY"];

export type ShopGate =
  | { orderable: true }
  | { orderable: false; reason: "inactive" | "compliance" | "closed" | "paused" };

/** Single source of truth for whether a shop can take an order right now. */
export function shopGate(
  shop: Pick<Shop, "status" | "type" | "complianceVerified" | "isAcceptingOrders" | "openingHours" | "slug">,
  settings: PlatformSettings,
  now = new Date(),
): ShopGate {
  if (shop.status !== "ACTIVE" || isRemovedShop(shop.slug)) return { orderable: false, reason: "inactive" };
  if (shop.type === "PHARMACY" && !(settings.operations.pharmacyEnabled && shop.complianceVerified))
    return { orderable: false, reason: "compliance" };
  if (FOOD_TYPES.includes(shop.type) && !(settings.operations.foodEnabled && shop.complianceVerified))
    return { orderable: false, reason: "compliance" };
  if (!shop.isAcceptingOrders) return { orderable: false, reason: "paused" };
  // Platform own-stock hub is always open (milk / veg / fruit 24×7).
  if (shop.slug === PLATFORM_SHOP_SLUG) return { orderable: true };
  if (shop.slug === CHOPATI_SLUG && !isChopatiLive(now)) return { orderable: false, reason: "closed" };
  const p = istParts(now);
  if (!isOpenAt(shop.openingHours, p.weekday, p.hhmm)) return { orderable: false, reason: "closed" };
  return { orderable: true };
}
