"use client";

import { useRouter } from "next/navigation";
import { setQty } from "@/components/cart-store";
import { useI18n } from "@/components/providers";
import { Button } from "@/components/ui";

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
