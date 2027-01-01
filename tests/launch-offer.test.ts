import { describe, expect, it } from "vitest";
import { couponDiscount } from "@/server/pricing";
import { couponIssueKey } from "@/lib/coupon-issue";
import { en } from "@/lib/i18n/en";
import { hi } from "@/lib/i18n/hi";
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
    expect(launchOfferPublicState({ ...liveCoupon, usedCount: LAUNCH_OFFER_USAGE_LIMIT }, noon)).toBe("ended");
    expect(launchOfferPublicState({ ...liveCoupon, autoExpired: true, active: false }, noon)).toBe("ended");
    expect(launchOfferPublicState(liveCoupon, new Date("2027-01-02T00:00:00+05:30"))).toBe("ended");
    expect(launchOfferPublicState(liveCoupon, new Date("2026-12-31T23:00:00+05:30"))).toBe("hidden");
  });

  it("tells customers today's 100 orders are completed and they must pay the real amount", () => {
    expect(LAUNCH_OFFER_COPY.ended.join(" ")).toContain("Today's 100 orders are completed.");
    expect(LAUNCH_OFFER_COPY.ended.join(" ")).toContain("pay the real amount");
    expect(en["launchOffer.endedTitle"]).toBe("Today's 100 orders are completed.");
    expect(en["launchOffer.endedBody"]).toBe("If you want to order, you have to pay the real amount.");
    expect(hi["launchOffer.endedTitle"]).toContain("100");
    expect(couponIssueKey("expired", "FIRST100")).toBe("launchOffer.endedBody");
  });

  it("keeps live copy free of remaining-slot counts", () => {
    const blob = LAUNCH_OFFER_COPY.live.join(" ");
    expect(blob.toLowerCase()).not.toContain("first 100");
    expect(blob.toLowerCase()).not.toContain("100 orders");
    expect(blob).not.toContain("100/100");
  });

  it("maps a second FIRST100 apply to the one-time customer validation", () => {
    expect(couponIssueKey("already_used", "FIRST100")).toBe("cart.couponAlreadyUsed");
  });

  it("keeps the coupon field optional", () => {
    expect(en["cart.couponCode"].toLowerCase()).toContain("optional");
    expect(hi["cart.couponCode"]).toContain("वैकल्पिक");
  });
});
