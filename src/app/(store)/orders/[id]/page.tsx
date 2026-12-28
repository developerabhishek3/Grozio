import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { displayPhone } from "@/lib/phone";
import { formatDateTime, minutesUntil } from "@/lib/time";
import { getSettings } from "@/server/settings";
import { customerCancelMode, TRACKING_STEPS } from "@/server/order-state";
import { ActionForm } from "@/components/action-form";
import { LiveTrackingMap } from "@/components/live-tracking-map";
import { StatusBadge } from "@/components/status-badge";
import { Alert, Card, Field, Select, Textarea, cn } from "@/components/ui";
import { cancelMyOrder, createTicket, submitReview } from "@/app/actions/customer";
import { ReorderButton, RetryPayment } from "./order-actions";

export const metadata = { title: "Order" };

export default async function OrderTrackingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ placed?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const user = await requireUser(`/orders/${id}`);
  const [{ t, lang }, settings] = await Promise.all([getT(), getSettings()]);
  const order = await db.order.findFirst({
    where: { id, customerId: user.id },
    include: {
      items: { include: { variant: { include: { product: true } } } },
      shop: true,
      rider: { include: { user: { select: { phone: true } } } },
      history: { orderBy: { createdAt: "asc" } },
      refunds: { orderBy: { createdAt: "desc" } },
      review: true,
      payments: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!order) notFound();

  const addr = order.addressSnapshot as Record<string, string | null>;
  const reached = new Map(order.history.map((h) => [h.toStatus, h.createdAt]));
  const stepIdx = TRACKING_STEPS.indexOf(order.status);
  const currentIdx = stepIdx >= 0 ? stepIdx : Math.max(...TRACKING_STEPS.map((s, i) => (reached.has(s) ? i : -1)));
  const cancelMode = customerCancelMode(order.status);
  const showOtp = ["RIDER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY", "READY_FOR_PICKUP", "PREPARING", "ACCEPTED", "PLACED"].includes(order.status);
  const unpaid = order.paymentMethod === "ONLINE" && (order.status === "PENDING_PAYMENT" || order.status === "PAYMENT_FAILED");
  const showMap = !unpaid && !["CANCELLED", "REJECTED", "REFUNDED", "REFUND_INITIATED", "DELIVERY_FAILED", "DELIVERED"].includes(order.status);
  const eta = order.placedAt && !["DELIVERED", "CANCELLED", "REJECTED", "REFUNDED"].includes(order.status) ? Math.max(1, Math.round(minutesUntil(new Date(order.placedAt.getTime() + order.etaMinutes * 60_000)))) : null;
  // After pickup the map shows the live arrival time, so don't show the original estimate next to it.
  const liveEta = ["PICKED_UP", "OUT_FOR_DELIVERY"].includes(order.status) && order.rider?.lastLat != null;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {sp.placed && order.status !== "PENDING_PAYMENT" && order.status !== "PAYMENT_FAILED" && <Alert tone="green">✅ {t("status.PLACED")} — #{order.orderNo}</Alert>}

      <Card className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="text-xs text-gray-500">
              {t("orders.orderNo")} #{order.orderNo} · {formatDateTime(order.createdAt, lang)}
            </div>
            <h1 className="text-xl font-black">{t(`status.${order.status}`)}</h1>
            {eta && !liveEta && ["PLACED", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "RIDER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY"].includes(order.status) && (
              <p className="text-sm font-semibold text-brand-green">⏱ {t("orders.eta", { min: eta })}</p>
            )}
          </div>
          <span className="flex items-center gap-1 text-xs text-gray-500">
            <span className="h-2 w-2 animate-pulse rounded-full bg-brand-green" /> {t("orders.liveUpdates")}
          </span>
        </div>

        {unpaid && (
          <div className="mt-3 space-y-2">
            <Alert tone={order.status === "PAYMENT_FAILED" ? "red" : "yellow"}>{order.status === "PAYMENT_FAILED" ? t("checkout.paymentFailed") : t("status.PENDING_PAYMENT")}</Alert>
            <RetryPayment orderId={order.id} brand={pick(lang, settings.brand.name, settings.brand.nameHi)} />
          </div>
        )}

        {!unpaid && !["CANCELLED", "REJECTED", "REFUND_INITIATED", "REFUNDED", "DELIVERY_FAILED"].includes(order.status) && (
          <ol className="mt-4 space-y-0">
            {TRACKING_STEPS.map((s, i) => {
              const done = i <= currentIdx;
              return (
                <li key={s} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span className={cn("mt-0.5 h-4 w-4 rounded-full border-2", done ? "border-brand-green bg-brand-green" : "border-gray-300 bg-white")} />
                    {i < TRACKING_STEPS.length - 1 && <span className={cn("w-0.5 flex-1", i < currentIdx ? "bg-brand-green" : "bg-gray-200")} style={{ minHeight: 18 }} />}
                  </div>
                  <div className="pb-2 text-sm">
                    <span className={cn(done ? "font-semibold" : "text-gray-400")}>{t(`status.${s}`)}</span>
                    {reached.get(s) && <span className="ml-2 text-xs text-gray-500">{formatDateTime(reached.get(s), lang)}</span>}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {(order.cancelReason || order.rejectReason || order.failReason) && <p className="mt-3 text-sm text-gray-700">{order.cancelReason ?? order.rejectReason ?? order.failReason}</p>}
      </Card>

      {showOtp && order.paymentStatus !== "FAILED" && !unpaid && (
        <Card className="flex items-center justify-between bg-yellow-50 p-4">
          <div>
            <div className="text-xs font-bold uppercase text-gray-600">{t("orders.deliveryOtp")}</div>
            <div className="text-xs text-gray-600">{t("orders.otpHint")}</div>
          </div>
          <div className="font-mono text-3xl font-black tracking-widest">{order.deliveryOtp}</div>
        </Card>
      )}

      {showMap && (
        <LiveTrackingMap
          orderId={order.id}
          height={400}
          initial={{
            status: order.status,
            shop: { lat: order.shop.lat, lng: order.shop.lng, name: order.shop.name, nameHi: order.shop.nameHi },
            drop: { lat: order.dropLat, lng: order.dropLng },
            rider: order.rider
              ? {
                  name: order.rider.fullName,
                  lat: order.rider.lastLat,
                  lng: order.rider.lastLng,
                  lastSeenAt: order.rider.lastSeenAt?.toISOString() ?? null,
                }
              : null,
          }}
        />
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4 text-sm">
          <div className="text-xs font-bold uppercase text-gray-500">{t("orders.shopDetails")}</div>
          <Link href={`/shops/${order.shop.slug}`} className="mt-1 block font-bold">
            {pick(lang, order.shop.name, order.shop.nameHi)}
          </Link>
          <div className="text-gray-600">{order.shop.addressLine}</div>
        </Card>
        <Card className="p-4 text-sm">
          <div className="text-xs font-bold uppercase text-gray-500">{t("orders.riderDetails")}</div>
          {order.rider ? (
            <>
              <div className="mt-1 font-bold">🛵 {order.rider.fullName}</div>
              {["RIDER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY"].includes(order.status) && (
                <a href={`tel:+${order.rider.user.phone}`} className="font-semibold text-brand-green">
                  📞 {displayPhone(order.rider.user.phone)}
                </a>
              )}
            </>
          ) : (
            <div className="mt-1 text-gray-500">—</div>
          )}
        </Card>
      </div>

      <Card className="p-4 text-sm">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-bold">{t("orders.items")}</h2>
          <StatusBadge status={order.status} label={`${t("orders.paymentStatus")}: ${t(`pay.${order.paymentStatus}`)} · ${order.paymentMethod === "COD" ? "COD" : "Online"}`} />
        </div>
        <ul className="divide-y">
          {order.items.map((i) => (
            <li key={i.id} className="flex justify-between py-1.5">
              <span>
                {i.qty} × {pick(lang, i.nameSnapshot, i.nameHiSnapshot)} <span className="text-gray-500">({i.variantLabel})</span>
              </span>
              <span>{formatPaise(i.lineTotalPaise)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-2 space-y-0.5 border-t pt-2">
          <div className="flex justify-between">
            <span>{t("cart.itemsTotal")}</span>
            <span>{formatPaise(order.itemsTotalPaise)}</span>
          </div>
          <div className="flex justify-between">
            <span>{t("cart.deliveryFee")}</span>
            <span>{order.deliveryFeePaise ? formatPaise(order.deliveryFeePaise) : t("cart.free")}</span>
          </div>
          {order.discountPaise > 0 && (
            <div className="flex justify-between text-brand-green">
              <span>
                {t("cart.discount")} ({order.couponCode})
              </span>
              <span>− {formatPaise(order.discountPaise)}</span>
            </div>
          )}
          {order.promoCreditPaise > 0 && (
            <div className="flex justify-between text-brand-green">
              <span>{t("cart.promoCredit")}</span>
              <span>− {formatPaise(order.promoCreditPaise)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold">
            <span>{t("common.total")}</span>
            <span>{formatPaise(order.totalPaise)}</span>
          </div>
        </div>
        {order.refunds.map((r) => (
          <p key={r.id} className="mt-2 text-sm font-semibold text-blue-700">
            ↩ {t("orders.refundInfo", { amount: formatPaise(r.amountPaise), status: r.status })}
          </p>
        ))}
        <div className="mt-3 text-xs text-gray-600">
          📍 {[addr.house, addr.locality, addr.road, addr.landmark, addr.city, addr.pinCode].filter(Boolean).join(", ")}
          {order.instructions && <div>📝 {order.instructions}</div>}
        </div>
      </Card>

      <div className="flex flex-wrap gap-2">
        {!unpaid && order.status !== "PENDING_PAYMENT" && (
          <Link href={`/invoice/${order.id}`} className="inline-flex h-10 items-center rounded-lg border border-gray-300 bg-white px-4 text-sm font-semibold">
            🧾 {t("orders.receipt")}
          </Link>
        )}
        <ReorderButton
          shop={{ shopId: order.shop.id, shopName: order.shop.name, shopNameHi: order.shop.nameHi, shopSlug: order.shop.slug }}
          items={order.items.map((i) => ({ variantId: i.variantId, productId: i.productId, name: i.nameSnapshot, nameHi: i.nameHiSnapshot, label: i.variantLabel, pricePaise: i.variant.pricePaise, mrpPaise: i.variant.mrpPaise, imageUrl: i.variant.product.imageUrl, qty: i.qty }))}
        />
        {settings.brand.whatsappNumber && (
          <a href={`https://wa.me/${settings.brand.whatsappNumber}?text=${encodeURIComponent(`Order #${order.orderNo}`)}`} className="inline-flex h-10 items-center rounded-lg border border-gray-300 bg-white px-4 text-sm font-semibold">
            💬 {t("orders.contactSupport")}
          </a>
        )}
      </div>

      {cancelMode !== "none" && (
        <Card className="p-4">
          <h2 className="mb-2 font-bold">{cancelMode === "direct" ? t("orders.cancel") : t("orders.requestCancel")}</h2>
          <ActionForm action={cancelMyOrder} confirm={t("orders.cancelConfirm")} submitLabel={cancelMode === "direct" ? t("orders.cancel") : t("orders.requestCancel")} submitVariant="danger" className="space-y-2">
            <input type="hidden" name="orderId" value={order.id} />
            <Textarea name="reason" placeholder={t("orders.cancelReason")} maxLength={200} />
          </ActionForm>
        </Card>
      )}

      {order.status === "DELIVERED" && !order.review && (
        <Card className="p-4">
          <h2 className="mb-2 font-bold">⭐ {t("orders.rate")}</h2>
          <ActionForm action={submitReview} submitLabel={t("common.submit")} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="orderId" value={order.id} />
            <Field label={t("orders.rateShop")} required>
              <Select name="shopRating" defaultValue="5">
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {"★".repeat(n)}
                  </option>
                ))}
              </Select>
            </Field>
            {order.riderId && (
              <Field label={t("orders.rateDelivery")}>
                <Select name="deliveryRating" defaultValue="5">
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {"★".repeat(n)}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label={t("orders.comment")} className="sm:col-span-2">
              <Textarea name="comment" maxLength={500} />
            </Field>
          </ActionForm>
        </Card>
      )}
      {order.review && <Alert tone="green">{t("orders.thanksRating")} {"★".repeat(order.review.shopRating)}</Alert>}

      {order.status !== "PENDING_PAYMENT" && (
        <details className="rounded-xl border border-gray-200 bg-white p-4">
          <summary className="cursor-pointer font-bold">⚠️ {t("orders.complaint")}</summary>
          <ActionForm action={createTicket} submitLabel={t("common.submit")} className="mt-3 space-y-2">
            <input type="hidden" name="orderId" value={order.id} />
            <input type="hidden" name="subject" value={`Order #${order.orderNo}`} />
            <Field label={t("support.against")}>
              <Select name="against">
                <option value="SHOP">{t("support.against.SHOP")}</option>
                <option value="RIDER">{t("support.against.RIDER")}</option>
                <option value="PAYMENT">{t("support.against.PAYMENT")}</option>
                <option value="PLATFORM">{t("support.against.PLATFORM")}</option>
              </Select>
            </Field>
            <Field label={t("support.message")} required>
              <Textarea name="message" required minLength={5} maxLength={2000} />
            </Field>
          </ActionForm>
        </details>
      )}
    </div>
  );
}
