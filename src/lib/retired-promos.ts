/** Customer-facing PWA no longer advertises these launch coupons. */
export const RETIRED_CUSTOMER_COUPON_CODES = ["WELCOME50", "FREEDEL"] as const;

export function isRetiredCustomerCoupon(code: string) {
  return (RETIRED_CUSTOMER_COUPON_CODES as readonly string[]).includes(code.trim().toUpperCase());
}

export function isRetiredPromoBanner(banner: {
  title: string;
  titleHi?: string | null;
  subtitle?: string | null;
  subtitleHi?: string | null;
}) {
  const blob = `${banner.title} ${banner.titleHi ?? ""} ${banner.subtitle ?? ""} ${banner.subtitleHi ?? ""}`.toUpperCase();
  return /WELCOME\s*50|WELCOME50|FREEDEL|FREE\s*DEL|₹50 OFF|50 OFF YOUR FIRST|पहले ऑर्डर/.test(blob);
}
