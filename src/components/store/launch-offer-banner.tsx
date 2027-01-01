"use client";

import { useI18n } from "@/components/providers";
import type { LaunchOfferPublicState } from "@/lib/launch-offer";

export function LaunchOfferBanner({ state }: { state: LaunchOfferPublicState }) {
  const { t } = useI18n();
  if (state === "hidden") return null;
  const ended = state === "ended";
  return (
    <div
      className={`rounded-xl border px-3 py-2.5 text-sm ${ended ? "border-gray-200 bg-gray-50 text-gray-800" : "border-green-200 bg-green-50 text-brand-ink"}`}
      role="status"
    >
      <p className="font-bold">{ended ? t("launchOffer.endedTitle") : t("launchOffer.liveTitle")}</p>
      <p className="mt-0.5">{ended ? t("launchOffer.endedBody") : t("launchOffer.liveBody")}</p>
      {!ended && <p className="mt-0.5 text-xs text-gray-600">{t("launchOffer.liveHint")}</p>}
    </div>
  );
}
