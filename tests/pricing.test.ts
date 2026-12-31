import { describe, expect, it } from "vitest";
import { couponDiscount, isOpenAt, quoteDelivery, riderEarning } from "@/server/pricing";
import { DEFAULT_SETTINGS, type PlatformSettings } from "@/server/settings-defaults";

const settings = (patch: Partial<PlatformSettings["delivery"]> = {}): PlatformSettings => ({ ...DEFAULT_SETTINGS, delivery: { ...DEFAULT_SETTINGS.delivery, ...patch } });
const shop = { lat: 25.3505, lng: 78.8005, deliveryRadiusKm: 5, prepTimeMinutes: 15 };
const zone = { id: "z1", centerLat: 25.3505, centerLng: 78.8005, radiusKm: 3, deliveryFeePaise: 2500, active: true };
// ~1.1 km north of the shop
const near = { lat: 25.3605, lng: 78.8005 };

describe("quoteDelivery", () => {
  it("rejects addresses outside every active zone", () => {
    const q = quoteDelivery(settings(), shop, near, [{ ...zone, active: false }], 50000);
    expect(q).toMatchObject({ serviceable: false, reason: "outside_zone" });
  });

  it("keeps customer delivery free inside a serviceable zone", () => {
    const q = quoteDelivery(settings(), shop, near, [zone], 50000);
    expect(q.serviceable).toBe(true);
    if (q.serviceable) {
      expect(q.distanceKm).toBeGreaterThan(1);
      expect(q.distanceKm).toBeLessThan(2);
      expect(q.feePaise).toBe(0);
      expect(q.freeDelivery).toBe(true);
      expect(q.etaMinutes).toBeGreaterThanOrEqual(DEFAULT_SETTINGS.operations.deliveryPromiseMin);
    }
  });

  it("keeps delivery free for flat and zone pricing modes", () => {
    const flat = quoteDelivery(settings({ mode: "FLAT", flatFeePaise: 1999 }), shop, near, [zone], 50000);
    const byZone = quoteDelivery(settings({ mode: "ZONE" }), shop, near, [zone], 50000);
    expect(flat.serviceable && flat.feePaise).toBe(0);
    expect(byZone.serviceable && byZone.feePaise).toBe(0);
  });

  it("refuses drops beyond the shop's radius", () => {
    const far = { lat: 25.3505 + 0.03, lng: 78.8005 }; // ~3.3 km straight, ~4.3 km road
    const q = quoteDelivery(settings(), { ...shop, deliveryRadiusKm: 2 }, far, [{ ...zone, radiusKm: 10 }], 50000);
    expect(q).toMatchObject({ serviceable: false, reason: "too_far" });
  });

  it("applies free delivery above the threshold and during a campaign", () => {
    const threshold = quoteDelivery(settings({ freeDeliveryAbovePaise: 30000 }), shop, near, [zone], 30000);
    expect(threshold.serviceable && threshold.feePaise).toBe(0);
    const until = new Date(Date.now() + 86400_000).toISOString();
    const campaign = quoteDelivery(settings({ freeDeliveryCampaignUntil: until }), shop, near, [zone], 100);
    expect(campaign.serviceable && campaign.freeDelivery).toBe(true);
    const expired = quoteDelivery(settings({ freeDeliveryCampaignUntil: "2020-01-01T00:00:00Z" }), shop, near, [zone], 100);
    expect(expired.serviceable && expired.feePaise).toBe(0);
  });
});

describe("riderEarning", () => {
  it("is base pay plus per-km, unless overridden", () => {
    expect(riderEarning(DEFAULT_SETTINGS, 2)).toBe(2000 + 600);
    expect(riderEarning(DEFAULT_SETTINGS, 2, 4000)).toBe(4000);
  });
});

describe("couponDiscount", () => {
  it("caps percent discounts and never exceeds item value", () => {
    expect(couponDiscount({ type: "PERCENT", value: 10, maxDiscountPaise: 5000 }, 100000, 2000)).toEqual({ itemDiscount: 5000, deliveryDiscount: 0 });
    expect(couponDiscount({ type: "FLAT", value: 10000, maxDiscountPaise: null }, 6000, 2000)).toEqual({ itemDiscount: 6000, deliveryDiscount: 0 });
    expect(couponDiscount({ type: "FREE_DELIVERY", value: 0, maxDiscountPaise: null }, 6000, 2000)).toEqual({ itemDiscount: 0, deliveryDiscount: 2000 });
  });
});

describe("isOpenAt", () => {
  const hours = { mon: [["08:00", "21:00"]], tue: [["20:00", "02:00"]], wed: [] };
  it("handles same-day, overnight and closed days", () => {
    expect(isOpenAt(hours, "mon", "08:00")).toBe(true);
    expect(isOpenAt(hours, "mon", "21:00")).toBe(false);
    expect(isOpenAt(hours, "tue", "01:30")).toBe(true);
    expect(isOpenAt(hours, "tue", "12:00")).toBe(false);
    expect(isOpenAt(hours, "wed", "12:00")).toBe(false);
    expect(isOpenAt(null, "mon", "12:00")).toBe(false);
  });
});
