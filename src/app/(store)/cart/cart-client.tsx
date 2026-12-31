"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useCart, updateLineQty, clearShop, type ShopCart } from "@/components/cart-store";
import { useI18n } from "@/components/providers";
import { Bill, type BillQuote } from "@/components/store/bill";
import { formatPaise } from "@/lib/money";
import { Alert, Button, Card, EmptyState, LinkButton } from "@/components/ui";
import { ordersAreOpen } from "@/lib/order-window";

type QuoteLine = { variantId: string; variantLabel?: string; qty: number; requestedQty: number; stock: number; unitPricePaise: number; issue: string | null };
type Quote = BillQuote & { ok: boolean; lines: QuoteLine[]; belowMinOrderByPaise: number; gate: { orderable: boolean; reason?: string } };

function ShopCartCard({ sc, loggedIn, ordersOpen }: { sc: ShopCart; loggedIn: boolean; ordersOpen: boolean }) {
  const { t, pick } = useI18n();
  const [q, setQ] = useState<Quote | null>(null);
  const lines = Object.values(sc.lines);
  const key = lines.map((l) => `${l.variantId}:${l.qty}`).join(",");

  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/cart/quote", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ shopId: sc.shopId, items: lines.map((l) => ({ variantId: l.variantId, qty: l.qty })) }),
      signal: ctrl.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setQ(j))
      .catch(() => {});
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sc.shopId, key]);

  const issueFor = (variantId: string) => q?.lines.find((l) => l.variantId === variantId);

  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <Link href={`/shops/${sc.shopSlug}`} className="font-bold">
          🏪 {pick(sc.shopName, sc.shopNameHi)}
        </Link>
        <button type="button" className="min-h-11 px-2 text-xs font-semibold text-red-600" onClick={() => clearShop(sc.shopId)}>
          {t("common.clear")}
        </button>
      </div>
      <ul className="divide-y">
        {lines.map((l) => {
          const ql = issueFor(l.variantId);
          const price = ql?.unitPricePaise ?? l.pricePaise;
          return (
            <li key={l.variantId} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{pick(l.name, l.nameHi)}</div>
                <div className="text-xs text-gray-500">
                  {ql?.variantLabel ?? l.label} · {formatPaise(price)}
                </div>
                {ql?.issue && (
                  <div className="text-xs font-semibold text-red-600">
                    {ql.issue === "qty_reduced" ? t("product.onlyLeft", { n: ql.stock }) : ql.issue === "prescription" ? t("product.prescriptionRequired") : t("product.outOfStock")}
                  </div>
                )}
              </div>
              <div className="inline-flex h-11 items-center rounded-lg bg-brand-green font-bold text-white">
                <button type="button" className="h-full min-w-11 px-2.5" aria-label="Decrease" onClick={() => updateLineQty(sc.shopId, l.variantId, l.qty - 1)}>
                  −
                </button>
                <span>{l.qty}</span>
                <button type="button" className="h-full min-w-11 px-2.5" aria-label="Increase" disabled={ql ? l.qty >= ql.stock : false} onClick={() => updateLineQty(sc.shopId, l.variantId, l.qty + 1)}>
                  +
                </button>
              </div>
              <div className="w-16 text-right text-sm font-semibold">{formatPaise(price * l.qty)}</div>
            </li>
          );
        })}
      </ul>
      {q ? (
        <div className="mt-3 space-y-3">
          {!q.gate.orderable && <Alert tone="red">{q.gate.reason === "closed" ? t("shop.closedNow") : q.gate.reason === "compliance" ? t("shop.compliancePending") : t("shop.notAccepting")}</Alert>}
          {q.delivery && !q.delivery.serviceable && <Alert tone="yellow">{t("shop.outOfRange")}</Alert>}
          {q.belowMinOrderByPaise > 0 && <Alert tone="yellow">{t("cart.minOrderNote", { amount: formatPaise(q.belowMinOrderByPaise) })}</Alert>}
          {q.lines.some((l) => l.issue) && (
            <Alert tone="red">
              {t("cart.stockChanged")}{" "}
              <button
                className="font-bold underline"
                onClick={() => q.lines.forEach((l) => l.issue && updateLineQty(sc.shopId, l.variantId, l.qty))}
              >
                {t("common.apply")}
              </button>
            </Alert>
          )}
          <Bill q={q} />
          {!ordersOpen && <Alert tone="yellow">{t("checkout.ordersPausedBanner")}</Alert>}
          {loggedIn ? (
            <LinkButton href={`/checkout?shop=${sc.shopId}`} size="lg" className="w-full">
              {t("cart.checkout")} · {formatPaise(q.totalPaise)}
            </LinkButton>
          ) : (
            <LinkButton href={`/login?next=${encodeURIComponent(`/checkout?shop=${sc.shopId}`)}`} size="lg" className="w-full">
              {t("cart.loginToCheckout")}
            </LinkButton>
          )}
        </div>
      ) : (
        <div className="mt-3 h-24 animate-pulse rounded-lg bg-gray-100" />
      )}
    </Card>
  );
}

export function CartClient({ loggedIn }: { loggedIn: boolean }) {
  const cart = useCart();
  const { t } = useI18n();
  const shops = Object.values(cart);
  if (shops.length === 0)
    return (
      <EmptyState icon="🛒" title={t("cart.empty")}>
        <LinkButton href="/" className="mt-2">
          {t("cart.startShopping")}
        </LinkButton>
      </EmptyState>
    );
  return (
    <div className="space-y-4">
      {shops.length > 1 && <Alert tone="blue">{t("cart.oneShopNote")}</Alert>}
      <div className="grid gap-4 md:grid-cols-2">
        {shops.map((sc) => (
          <ShopCartCard key={sc.shopId} sc={sc} loggedIn={loggedIn} ordersOpen={ordersAreOpen()} />
        ))}
      </div>
      <Button variant="ghost" onClick={() => history.back()}>
        ← {t("common.back")}
      </Button>
    </div>
  );
}
