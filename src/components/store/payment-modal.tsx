"use client";

import { useI18n } from "@/components/providers";
import { Button } from "@/components/ui";
import { formatPaise } from "@/lib/money";

/** Development-only gateway stand-in (PAYMENT_PROVIDER=mock). */
export function MockGatewayModal({ amountPaise, onResult }: { amountPaise: number; onResult: (o: "success" | "failure" | "dismissed") => void }) {
  const { t } = useI18n();
  return (
    <div className="fixed inset-0 z-[950] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal>
      <div className="w-full max-w-sm rounded-2xl bg-white p-5">
        <div className="text-lg font-bold">{t("checkout.mockTitle")}</div>
        <p className="mt-1 text-sm text-gray-600">{t("checkout.mockNote")}</p>
        <div className="my-4 text-3xl font-black">{formatPaise(amountPaise)}</div>
        <div className="grid gap-2">
          <Button onClick={() => onResult("success")}>{t("checkout.mockSuccess")}</Button>
          <Button variant="danger" onClick={() => onResult("failure")}>
            {t("checkout.mockFail")}
          </Button>
          <Button variant="secondary" onClick={() => onResult("dismissed")}>
            {t("common.cancel")}
          </Button>
        </div>
      </div>
    </div>
  );
}
