"use client";

import { formatPaise } from "@/lib/money";
import { useI18n } from "@/components/providers";

export type BillQuote = {
  itemsTotalPaise: number;
  mrpTotalPaise: number;
  taxPaise: number;
  deliveryFeePaise: number;
  discountPaise: number;
  promoCreditPaise: number;
  totalPaise: number;
  savingsPaise: number;
  delivery: { serviceable: boolean; distanceKm: number; etaMinutes?: number; freeDelivery?: boolean } | null;
};

export function Bill({ q }: { q: BillQuote }) {
  const { t } = useI18n();
  const row = (label: string, value: string, cls = "") => (
    <div className={`flex justify-between py-0.5 ${cls}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
  return (
    <div className="text-sm">
      {row(t("cart.itemsTotal"), formatPaise(q.itemsTotalPaise))}
      {q.delivery?.serviceable
        ? row(`${t("cart.deliveryFee")} (${q.delivery.distanceKm.toFixed(1)} ${t("common.km")})`, q.deliveryFeePaise === 0 ? t("cart.free") : formatPaise(q.deliveryFeePaise))
        : null}
      {q.discountPaise > 0 && row(t("cart.discount"), `− ${formatPaise(q.discountPaise)}`, "text-brand-green")}
      {q.promoCreditPaise > 0 && row(t("cart.promoCredit"), `− ${formatPaise(q.promoCreditPaise)}`, "text-brand-green")}
      <div className="my-1 border-t border-dashed" />
      {row(t("cart.toPay"), formatPaise(q.totalPaise), "text-base font-bold")}
      {q.taxPaise > 0 && <div className="text-xs text-gray-500">{t("cart.taxIncluded")} {formatPaise(q.taxPaise)}</div>}
      {q.savingsPaise > 0 && <div className="mt-2 rounded-lg bg-green-50 px-3 py-2 text-sm font-semibold text-brand-green">🎉 {t("cart.savings")} {formatPaise(q.savingsPaise)}</div>}
    </div>
  );
}
