import { roadKm } from "@/lib/geo";
import type { PlatformSettings } from "./settings-defaults";

export type ShopForPricing = {
  lat: number;
  lng: number;
  deliveryRadiusKm: number;
  prepTimeMinutes: number;
};

export type ZoneForPricing = {
  id: string;
  centerLat: number;
  centerLng: number;
  radiusKm: number;
  deliveryFeePaise: number | null;
  active: boolean;
};

export type DeliveryQuote =
  | { serviceable: true; distanceKm: number; feePaise: number; etaMinutes: number; zoneId: string; freeDelivery: boolean }
  | { serviceable: false; reason: "outside_zone" | "too_far"; distanceKm: number };

/** Pure function — all delivery pricing rules live here and are unit-tested. */
export function quoteDelivery(
  settings: PlatformSettings,
  shop: ShopForPricing,
  drop: { lat: number; lng: number },
  zones: ZoneForPricing[],
  itemsTotalPaise: number,
  now = new Date(),
): DeliveryQuote {
  const distanceKm = roadKm(shop.lat, shop.lng, drop.lat, drop.lng);
  const zone = zones.find(
    (z) => z.active && roadKm(z.centerLat, z.centerLng, drop.lat, drop.lng, 1) <= z.radiusKm,
  );
  if (!zone) return { serviceable: false, reason: "outside_zone", distanceKm };

  const d = settings.delivery;
  const maxKm = Math.min(d.maxDistanceKm, shop.deliveryRadiusKm);
  if (distanceKm > maxKm) return { serviceable: false, reason: "too_far", distanceKm };

  let feePaise: number;
  if (d.mode === "FLAT") feePaise = d.flatFeePaise;
  else if (d.mode === "ZONE") feePaise = zone.deliveryFeePaise ?? d.flatFeePaise;
  else {
    const slab = [...d.slabs].sort((a, b) => a.uptoKm - b.uptoKm).find((s) => distanceKm <= s.uptoKm);
    if (!slab) return { serviceable: false, reason: "too_far", distanceKm };
    feePaise = slab.feePaise;
  }

  const campaignActive = d.freeDeliveryCampaignUntil ? new Date(d.freeDeliveryCampaignUntil) > now : false;
  const thresholdMet = d.freeDeliveryAbovePaise != null && itemsTotalPaise >= d.freeDeliveryAbovePaise;
  const freeDelivery = campaignActive || thresholdMet;
  if (freeDelivery) feePaise = 0;

  const travelMin = Math.ceil((distanceKm / Math.max(d.avgSpeedKmph, 5)) * 60);
  const etaMinutes = Math.max(settings.operations.deliveryPromiseMin, shop.prepTimeMinutes + travelMin + 10);

  return { serviceable: true, distanceKm, feePaise, etaMinutes, zoneId: zone.id, freeDelivery };
}

export function riderEarning(settings: PlatformSettings, distanceKm: number, overridePaise?: number | null): number {
  if (overridePaise != null) return overridePaise;
  return settings.delivery.riderBasePayPaise + Math.round(distanceKm * settings.delivery.riderPerKmPaise);
}

export type CouponForPricing = {
  type: "PERCENT" | "FLAT" | "FREE_DELIVERY";
  value: number;
  maxDiscountPaise: number | null;
};

export function couponDiscount(c: CouponForPricing, eligibleItemsPaise: number, deliveryFeePaise: number) {
  if (c.type === "FREE_DELIVERY") return { itemDiscount: 0, deliveryDiscount: deliveryFeePaise };
  let d = c.type === "PERCENT" ? Math.floor((eligibleItemsPaise * c.value) / 100) : c.value;
  if (c.maxDiscountPaise != null) d = Math.min(d, c.maxDiscountPaise);
  return { itemDiscount: Math.min(d, eligibleItemsPaise), deliveryDiscount: 0 };
}

/** Opening-hours check. hours: { mon: [["08:00","21:00"]], ... } evaluated in IST. */
export function isOpenAt(hours: unknown, weekday: string, hhmm: string): boolean {
  const h = hours as Record<string, [string, string][]> | null;
  const ranges = h?.[weekday] ?? [];
  return ranges.some(([from, to]) => (from <= to ? hhmm >= from && hhmm < to : hhmm >= from || hhmm < to));
}
