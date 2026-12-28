"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { clearShop, useCart } from "@/components/cart-store";
import { useI18n, useToast } from "@/components/providers";
import { Bill, type BillQuote } from "@/components/store/bill";
import { MockGatewayModal } from "@/components/store/payment-modal";
import { mockPay, openRazorpay, type CheckoutInfo } from "@/components/store/pay";
import { formatPaise } from "@/lib/money";
import { Alert, Button, Card, EmptyState, Input, LinkButton, Textarea, cn } from "@/components/ui";

type Addr = { id: string; label: string; text: string; isDefault: boolean };
type Quote = BillQuote & { ok: boolean; couponIssue: string | null; coupon: { code: string } | null; belowMinOrderByPaise: number; gate: { orderable: boolean }; lines: { issue: string | null; variantId: string; variantLabel?: string }[] };

function newKey() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID().replace(/-/g, "");
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function CheckoutClient({
  shopId,
  addresses,
  preselect,
  onlineAvailable,
  isMock,
  brand,
  promoCreditPaise,
  ordersOpen,
}: {
  shopId: string;
  addresses: Addr[];
  preselect?: string;
  onlineAvailable: boolean;
  isMock: boolean;
  brand: string;
  promoCreditPaise: number;
  ordersOpen: boolean;
}) {
  const { t, pick } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const cart = useCart();
  const sc = cart[shopId];
  const [addressId, setAddressId] = useState(preselect ?? addresses.find((a) => a.isDefault)?.id ?? addresses[0]?.id ?? "");
  const [method, setMethod] = useState<"ONLINE" | "COD">(onlineAvailable ? "ONLINE" : "COD");
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<string | null>(null);
  const [useCredit, setUseCredit] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [q, setQ] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false);
  const [mock, setMock] = useState<{ checkout: CheckoutInfo; orderId: string } | null>(null);
  const [launchNotice, setLaunchNotice] = useState(false);
  const items = useMemo(() => (sc ? Object.values(sc.lines).map((l) => ({ variantId: l.variantId, qty: l.qty })) : []), [sc]);
  // One idempotency key per checkout attempt: double-taps/retries can never create two orders.
  const idemSig = JSON.stringify([addressId, method, coupon, useCredit, items]);
  const [idem, setIdem] = useState(() => ({ sig: idemSig, key: newKey() }));
  if (idem.sig !== idemSig) setIdem({ sig: idemSig, key: newKey() });
  const idemKey = idem.key;

  useEffect(() => {
    if (!sc) return;
    const ctrl = new AbortController();
    fetch("/api/cart/quote", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ shopId, items, addressId: addressId || null, couponCode: coupon, usePromoCredit: useCredit }),
      signal: ctrl.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setQ(j))
      .catch(() => {});
    return () => ctrl.abort();
  }, [shopId, items, addressId, coupon, useCredit, sc]);

  if (!sc)
    return (
      <EmptyState icon="🛒" title={t("cart.empty")}>
        <LinkButton href="/">{t("cart.startShopping")}</LinkButton>
      </EmptyState>
    );

  const finish = (orderId: string) => {
    clearShop(shopId);
    router.push(`/orders/${orderId}?placed=1`);
  };

  async function place() {
    if (!addressId) return toast({ title: t("checkout.selectAddress"), tone: "error" });
    if (!ordersOpen) {
      setLaunchNotice(true);
      return;
    }
    setBusy(true);
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ shopId, items, addressId, paymentMethod: method, couponCode: coupon, usePromoCredit: useCredit, instructions: instructions || null, idempotencyKey: idemKey }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(false);
      if (j.code === "orders_not_open") {
        setLaunchNotice(true);
        return;
      }
      return toast({ title: j.error ?? t("common.error"), tone: "error" });
    }
    if (!j.checkout) return finish(j.orderId);
    if (j.checkout.provider === "mock") {
      setMock({ checkout: j.checkout, orderId: j.orderId });
      return;
    }
    try {
      const outcome = await openRazorpay(j.checkout, brand, j.orderNo);
      if (outcome === "failed") toast({ title: t("checkout.paymentFailed"), tone: "error" });
      // Order exists either way; the tracking page shows the verified payment status and lets the customer retry.
      finish(j.orderId);
    } catch {
      toast({ title: t("common.error"), tone: "error" });
      finish(j.orderId);
    }
  }

  return (
    <div className="grid gap-4 md:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold">{t("checkout.address")}</h2>
            <Link href={`/account/addresses/new?returnTo=${encodeURIComponent(`/checkout?shop=${shopId}`)}`} className="text-sm font-semibold text-brand-green">
              + {t("checkout.addAddress")}
            </Link>
          </div>
          {addresses.length === 0 && <Alert tone="yellow">{t("checkout.selectAddress")}</Alert>}
          <div className="space-y-2">
            {addresses.map((a) => (
              <label key={a.id} className={cn("flex cursor-pointer gap-3 rounded-lg border p-3", addressId === a.id ? "border-brand-green bg-green-50" : "border-gray-200")}>
                <input type="radio" name="address" checked={addressId === a.id} onChange={() => setAddressId(a.id)} />
                <div className="text-sm">
                  <div className="font-semibold">{a.label}</div>
                  <div className="text-gray-600">{a.text}</div>
                </div>
              </label>
            ))}
          </div>
          {q?.delivery && !q.delivery.serviceable && (
            <div className="mt-2">
              <Alert tone="red">{t("checkout.notServiceable")}</Alert>
            </div>
          )}
          {q?.delivery?.serviceable && q.delivery.etaMinutes && <p className="mt-2 text-sm font-semibold text-brand-green">⏱ {t("checkout.eta", { min: q.delivery.etaMinutes })}</p>}
        </Card>

        <Card className="p-4">
          <h2 className="mb-2 font-bold">{t("checkout.instructions")}</h2>
          <Textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={300} placeholder={t("checkout.instructionsPh")} />
        </Card>

        <Card className="p-4">
          <h2 className="mb-2 font-bold">{t("checkout.payment")}</h2>
          <div className="space-y-2">
            <label className={cn("flex gap-3 rounded-lg border p-3", !onlineAvailable && "opacity-50", method === "ONLINE" ? "border-brand-green bg-green-50" : "border-gray-200")}>
              <input type="radio" name="pm" disabled={!onlineAvailable} checked={method === "ONLINE"} onChange={() => setMethod("ONLINE")} />
              <div className="text-sm">
                <div className="font-semibold">💳 {t("checkout.online")}</div>
                {!onlineAvailable && <div className="text-xs text-red-600">{t("checkout.onlineUnavailable")}</div>}
                {isMock && onlineAvailable && <div className="text-xs text-orange-600">{t("checkout.mockNote")}</div>}
              </div>
            </label>
            <label className={cn("flex gap-3 rounded-lg border p-3", method === "COD" ? "border-brand-green bg-green-50" : "border-gray-200")}>
              <input type="radio" name="pm" checked={method === "COD"} onChange={() => setMethod("COD")} />
              <div className="text-sm font-semibold">💵 {t("checkout.cod")}</div>
            </label>
          </div>
        </Card>
      </div>

      <div className="space-y-4">
        <Card className="p-4">
          <h2 className="mb-1 font-bold">🏪 {pick(sc.shopName, sc.shopNameHi)}</h2>
          <ul className="mb-3 text-sm text-gray-700">
            {Object.values(sc.lines).map((l) => (
              <li key={l.variantId} className="flex justify-between">
                <span className="truncate">
                  {l.qty} × {pick(l.name, l.nameHi)} ({q?.lines.find((line) => line.variantId === l.variantId)?.variantLabel ?? l.label})
                </span>
              </li>
            ))}
          </ul>
          <div className="mb-3">
            {coupon ? (
              <div className="flex items-center justify-between rounded-lg bg-green-50 px-3 py-2 text-sm">
                <span className="font-mono font-bold text-brand-green">
                  {coupon} {q?.coupon ? "✓" : ""}
                </span>
                <button className="text-xs font-semibold text-red-600" onClick={() => setCoupon(null)}>
                  {t("cart.removeCoupon")}
                </button>
              </div>
            ) : (
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (couponInput.trim()) setCoupon(couponInput.trim().toUpperCase());
                }}
              >
                <Input value={couponInput} onChange={(e) => setCouponInput(e.target.value)} placeholder={t("cart.couponCode")} className="uppercase" maxLength={30} />
                <Button type="submit" variant="outline">
                  {t("common.apply")}
                </Button>
              </form>
            )}
            {coupon && q?.couponIssue && <p className="mt-1 text-xs font-semibold text-red-600">{q.couponIssue.replace(/_/g, " ")}</p>}
          </div>
          {promoCreditPaise > 0 && (
            <label className="mb-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={useCredit} onChange={(e) => setUseCredit(e.target.checked)} />
              {t("cart.promoCredit")}: {formatPaise(promoCreditPaise)}
            </label>
          )}
          {q ? <Bill q={q} /> : <div className="h-24 animate-pulse rounded bg-gray-100" />}
          {q && q.belowMinOrderByPaise > 0 && (
            <div className="mt-2">
              <Alert tone="yellow">{t("cart.minOrderNote", { amount: formatPaise(q.belowMinOrderByPaise) })}</Alert>
            </div>
          )}
          <Button size="lg" className="mt-4 w-full" disabled={busy || !q?.ok || !addressId} onClick={place}>
            {busy ? t("checkout.processing") : method === "COD" ? `${t("checkout.placeOrder")} · ${formatPaise(q?.totalPaise ?? 0)}` : t("checkout.payNow", { amount: formatPaise(q?.totalPaise ?? 0) })}
          </Button>
        </Card>
      </div>

      {launchNotice && (
        <div className="fixed inset-0 z-[960] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="orders-open-title">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-lg">
            <h2 id="orders-open-title" className="text-lg font-black text-brand-ink">
              {t("checkout.ordersOpenTitle")}
            </h2>
            <p className="mt-2 text-sm leading-6 text-gray-600">{t("checkout.ordersOpenBody")}</p>
            <Button className="mt-5 w-full" autoFocus onClick={() => setLaunchNotice(false)}>
              {t("checkout.ordersOpenOk")}
            </Button>
          </div>
        </div>
      )}

      {mock && (
        <MockGatewayModal
          amountPaise={mock.checkout.amountPaise}
          onResult={async (o) => {
            if (o !== "dismissed") {
              const r = await mockPay(mock.checkout.gatewayOrderId, o);
              if (r === "failed") toast({ title: t("checkout.paymentFailed"), tone: "error" });
            }
            finish(mock.orderId);
          }}
        />
      )}
    </div>
  );
}
