import { describe, expect, it } from "vitest";
import { couponDiscount } from "@/server/pricing";
import { couponIssueKey } from "@/lib/coupon-issue";
import {
  LAUNCH_OFFER_COPY,
  LAUNCH_OFFER_USAGE_LIMIT,
  launchOfferPublicState,
} from "@/lib/launch-offer";

const liveCoupon = {
  active: true,
  autoExpired: false,
  startsAt: new Date("2027-01-01T00:00:00+05:30"),
  endsAt: new Date("2027-01-01T23:59:59.999+05:30"),
  usedCount: 0,
  usageLimit: LAUNCH_OFFER_USAGE_LIMIT,
};

describe("FIRST100 launch offer", () => {
  it("never exceeds the order item total", () => {
    expect(couponDiscount({ type: "FLAT", value: 10000, maxDiscountPaise: 10000 }, 9900, 0)).toEqual({
      itemDiscount: 9900,
      deliveryDiscount: 0,
    });
    expect(couponDiscount({ type: "FLAT", value: 10000, maxDiscountPaise: 10000 }, 25000, 0)).toEqual({
      itemDiscount: 10000,
      deliveryDiscount: 0,
    });
  });

  it("is live on launch day and ends after the window or the cap", () => {
    const noon = new Date("2027-01-01T12:00:00+05:30");
    expect(launchOfferPublicState(liveCoupon, noon)).toBe("live");
    expect(launchOfferPublicState({ ...liveCoupon, usedCount: 40 }, noon)).toBe("ended");
    expect(launchOfferPublicState({ ...liveCoupon, autoExpired: true, active: false }, noon)).toBe("ended");
    expect(launchOfferPublicState(liveCoupon, new Date("2027-01-02T00:00:00+05:30"))).toBe("ended");
    expect(launchOfferPublicState(liveCoupon, new Date("2026-12-31T23:00:00+05:30"))).toBe("hidden");
  });

  it("does not expose the promotional order limit in customer copy", () => {
    const blob = [...LAUNCH_OFFER_COPY.live, ...LAUNCH_OFFER_COPY.ended].join(" ");
    expect(blob).not.toMatch(/\b40\b/);
    expect(blob.toLowerCase()).not.toContain("40 free");
    expect(blob).not.toContain("40/40");
  });

  it("maps a second FIRST100 apply to the one-time customer validation", () => {
    expect(couponIssueKey("already_used", "FIRST100")).toBe("cart.couponAlreadyUsed");
  });
});
