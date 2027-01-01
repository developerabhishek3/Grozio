/** Launch-day FIRST100 campaign. Customer APIs must never expose the redemption cap. */
export const LAUNCH_OFFER_CODE = "FIRST100";
export const LAUNCH_OFFER_DISCOUNT_PAISE = 10_000;
export const LAUNCH_OFFER_USAGE_LIMIT = 40;
export const LAUNCH_OFFER_STARTS_AT = new Date("2027-01-01T00:00:00+05:30");
export const LAUNCH_OFFER_ENDS_AT = new Date("2027-01-01T23:59:59.999+05:30");

export type LaunchOfferPublicState = "hidden" | "live" | "ended";

export function isLaunchOfferCode(code: string | null | undefined) {
  return (code ?? "").trim().toUpperCase() === LAUNCH_OFFER_CODE;
}

export function launchOfferPublicState(coupon: {
  active: boolean;
  autoExpired: boolean;
  startsAt: Date;
  endsAt: Date;
  usedCount: number;
  usageLimit: number | null;
} | null, now = new Date()): LaunchOfferPublicState {
  if (!coupon) return "hidden";
  if (now < coupon.startsAt) return "hidden";
  const exhausted = coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit;
  if (!coupon.active || coupon.autoExpired || exhausted || now > coupon.endsAt) return "ended";
  return "live";
}

/** Copy shown to customers. Never include remaining counts or the cap. */
export const LAUNCH_OFFER_COPY = {
  live: [
    "Your first order is on us! Use FIRST100.",
    "Enjoy ₹100 OFF on your first order today!",
    "A special DWAARTAK launch offer is waiting for you.",
  ],
  ended: [
    "Today's free-order offer has ended. Thank you for celebrating our launch with DWAARTAK!",
    "Today's launch offer has expired. You can still place your order at the regular price.",
  ],
} as const;
