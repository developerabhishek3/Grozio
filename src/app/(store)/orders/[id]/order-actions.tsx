"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setQty } from "@/components/cart-store";
import { useI18n, useToast } from "@/components/providers";
import { MockGatewayModal } from "@/components/store/payment-modal";
import { mockPay, openRazorpay, type CheckoutInfo } from "@/components/store/pay";
import { Button } from "@/components/ui";

export function RetryPayment({ orderId, brand }: { orderId: string; brand: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [mock, setMock] = useState<CheckoutInfo | null>(null);
  return (
    <>
      <Button
        size="lg"
        className="w-full"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const res = await fetch("/api/payments/retry", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ orderId }) });
          const j = await res.json();
          if (!res.ok) {
            setBusy(false);
            return toast({ title: j.error ?? t("common.error"), tone: "error" });
          }
          if (j.checkout.provider === "mock") return setMock(j.checkout);
          const r = await openRazorpay(j.checkout, brand, j.orderNo).catch(() => "failed" as const);
          if (r === "failed") toast({ title: t("checkout.paymentFailed"), tone: "error" });
          setBusy(false);
          router.refresh();
        }}
      >
        💳 {t("checkout.payNow", { amount: "" }).trim()}
      </Button>
      {mock && (
        <MockGatewayModal
          amountPaise={mock.amountPaise}
          onResult={async (o) => {
            if (o !== "dismissed") {
              const r = await mockPay(mock.gatewayOrderId, o);
              if (r === "failed") toast({ title: t("checkout.paymentFailed"), tone: "error" });
            }
            setMock(null);
            setBusy(false);
            router.refresh();
          }}
        />
      )}
    </>
  );
}

type ReorderItem = { variantId: string; productId: string; name: string; nameHi: string | null; label: string; pricePaise: number; mrpPaise: number | null; imageUrl: string | null; qty: number };

export function ReorderButton({ shop, items }: { shop: { shopId: string; shopName: string; shopNameHi: string | null; shopSlug: string }; items: ReorderItem[] }) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <Button
      variant="outline"
      onClick={() => {
        // Prices are re-validated server-side at checkout; these are only display hints.
        for (const { qty, ...line } of items) setQty(shop, line, qty);
        router.push("/cart");
      }}
    >
      🔁 {t("orders.reorder")}
    </Button>
  );
}
