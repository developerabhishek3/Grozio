import type { DictKey } from "@/lib/i18n/en";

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

export function couponIssueKey(issue: string | null | undefined): DictKey | null {
  if (!issue) return null;
  return KEYS[issue] ?? "cart.couponInvalid";
}
