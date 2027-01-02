"use client";

import { useI18n } from "@/components/providers";
import type { LaunchOfferPublicState } from "@/lib/launch-offer";

export function LaunchOfferBanner({ state }: { state: LaunchOfferPublicState }) {
  const { t } = useI18n();
  if (state !== "live") return null;
  return (
    <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2.5 text-sm text-brand-ink" role="status">
      <p className="font-bold">{t("launchOffer.liveTitle")}</p>
      <p className="mt-0.5">{t("launchOffer.liveBody")}</p>
      <p className="mt-0.5 text-xs text-gray-600">{t("launchOffer.liveHint")}</p>
    </div>
  );
}
