import type { DictKey } from "@/lib/i18n/en";
import { isLaunchOfferCode } from "@/lib/launch-offer";

const KEYS: Record<string, DictKey> = {
  invalid: "cart.couponInvalid",
  expired: "cart.couponExpired",
  min_order: "cart.couponMinOrder",
  limit: "cart.couponLimit",
  already_used: "cart.couponAlreadyUsed",
  first_order: "cart.couponFirstOrder",
  not_applicable: "cart.couponNotApplicable",
  login: "cart.couponLogin",
};

export function couponIssueKey(issue: string | null | undefined, code?: string | null): DictKey | null {
  if (!issue) return null;
  if (issue === "expired" && isLaunchOfferCode(code)) return "launchOffer.endedBody";
  return KEYS[issue] ?? "cart.couponInvalid";
}
