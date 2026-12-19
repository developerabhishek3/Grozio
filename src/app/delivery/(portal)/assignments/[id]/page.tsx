import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { googleMapsDirections } from "@/lib/geo";
import { formatPaise } from "@/lib/money";
import { displayPhone } from "@/lib/phone";
import { getRiderContext } from "@/server/rider";
import { ActionForm } from "@/components/action-form";
import { LiveTrackingMap } from "@/components/live-tracking-map";
import { StatusBadge } from "@/components/status-badge";
import { Alert, Card, Field, Input, Select } from "@/components/ui";
import { completeDeliveryAction, respondOffer, riderStep } from "@/app/actions/delivery";
import { ProofPhotoInput } from "@/components/proof-photo-input";

/** `id` is the order id (notification links point here). */
export default async function AssignmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { rider } = await getRiderContext(`/delivery/assignments/${id}`);
  const { t, lang } = await getT();
  const a = await db.deliveryAssignment.findFirst({
    where: { orderId: id, riderId: rider.id },
    orderBy: { offeredAt: "desc" },
    include: { order: { include: { shop: true, items: true } } },
  });
  if (!a) notFound();
  const o = a.order;
  const addr = o.addressSnapshot as Record<string, string | null>;
  const accepted = a.status === "ACCEPTED" || a.status === "PICKED_UP";
  const step = (op: string, label: string, variant: "primary" | "yellow" = "primary") => (
    <ActionForm action={riderStep} submitLabel={label} submitVariant={variant} submitClassName="w-full h-12 text-base">
      <input type="hidden" name="orderId" value={o.id} />
      <input type="hidden" name="op" value={op} />
    </ActionForm>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="font-mono text-xl font-black">#{o.orderNo}</h1>
        <StatusBadge status={o.status} label={t(`status.${o.status}`)} />
      </div>

      {a.status === "OFFERED" && (
        <Card className="flex gap-2 border-2 border-brand-yellow p-4">
          <ActionForm action={respondOffer} submitLabel={`✓ ${t("rider.accept")}`} submitClassName="flex-1">
            <input type="hidden" name="assignmentId" value={a.id} />
            <input type="hidden" name="accept" value="1" />
          </ActionForm>
          <ActionForm action={respondOffer} submitLabel={t("rider.decline")} submitVariant="secondary">
            <input type="hidden" name="assignmentId" value={a.id} />
            <input type="hidden" name="accept" value="0" />
          </ActionForm>
        </Card>
      )}
      {["CANCELLED", "DECLINED"].includes(a.status) && <Alert tone="red">{pick(lang, "This delivery is no longer assigned to you.", "यह डिलीवरी अब आपको असाइन नहीं है।")}</Alert>}

      {!["CANCELLED", "DECLINED", "FAILED", "COMPLETED"].includes(a.status) && (
        <LiveTrackingMap
          orderId={o.id}
          height={380}
          initial={{
            status: o.status,
            shop: { lat: o.shop.lat, lng: o.shop.lng, name: o.shop.name, nameHi: o.shop.nameHi },
            drop: { lat: o.dropLat, lng: o.dropLng },
            rider: {
              name: rider.fullName,
              lat: rider.lastLat,
              lng: rider.lastLng,
              lastSeenAt: rider.lastSeenAt?.toISOString() ?? null,
            },
          }}
        />
      )}

      <Card className="p-4 text-sm">
        <div className="text-xs font-bold uppercase text-gray-500">🏪 {t("rider.pickup")}</div>
        <div className="text-base font-bold">{pick(lang, o.shop.name, o.shop.nameHi)}</div>
        <div>
          {o.shop.addressLine}
          {o.shop.landmark && ` · ${o.shop.landmark}`}
        </div>
        <div className="mt-2 flex gap-3">
          <a href={googleMapsDirections(o.shop.lat, o.shop.lng)} target="_blank" rel="noreferrer" className="font-semibold text-brand-green">
            🧭 {t("rider.navigate")}
          </a>
          {accepted && o.shop.contactPhone && (
            <a href={`tel:+${o.shop.contactPhone}`} className="font-semibold text-brand-green">
              📞 {t("common.call")}
            </a>
          )}
        </div>
        {o.status !== "READY_FOR_PICKUP" && o.status !== "RIDER_ASSIGNED" && !o.pickedUpAt && accepted && <p className="mt-2 text-yellow-700">⏳ {t("rider.waitingShop")}</p>}
      </Card>

      <Card className="p-4 text-sm">
        <div className="text-xs font-bold uppercase text-gray-500">🏠 {t("rider.drop")}</div>
        {accepted || a.status === "COMPLETED" ? (
          <>
            <div className="text-base font-bold">{addr.contactName}</div>
            <div>{[addr.house, addr.locality, addr.road, addr.ward && `Ward ${addr.ward}`, addr.city].filter(Boolean).join(", ")}</div>
            {addr.landmark && <div className="font-semibold">📍 {addr.landmark}</div>}
            {(addr.instructions || o.instructions) && <div className="mt-1 rounded bg-yellow-50 p-2">📝 {[addr.instructions, o.instructions].filter(Boolean).join(" · ")}</div>}
            {accepted && (
              <div className="mt-2 flex gap-3">
                <a href={googleMapsDirections(o.dropLat, o.dropLng)} target="_blank" rel="noreferrer" className="font-semibold text-brand-green">
                  🧭 {t("rider.navigate")}
                </a>
                {addr.contactPhone && (
                  <a href={`tel:+${addr.contactPhone}`} className="font-semibold text-brand-green">
                    📞 {displayPhone(addr.contactPhone)}
                  </a>
                )}
              </div>
            )}
          </>
        ) : (
          <div>
            {[addr.locality, addr.landmark].filter(Boolean).join(", ")} · {o.distanceKm.toFixed(1)} km
          </div>
        )}
      </Card>

      <Card className="p-4 text-sm">
        <ul className="divide-y">
          {o.items.map((i) => (
            <li key={i.id} className="py-1">
              <b>{i.qty} ×</b> {pick(lang, i.nameSnapshot, i.nameHiSnapshot)} ({i.variantLabel})
            </li>
          ))}
        </ul>
        <div className="mt-2 flex justify-between border-t pt-2 font-bold">
          <span>{o.paymentMethod === "COD" ? `💵 ${t("rider.collectCash")}` : "✅ Prepaid"}</span>
          <span>{o.paymentMethod === "COD" ? formatPaise(o.totalPaise) : formatPaise(0)}</span>
        </div>
        <div className="text-xs text-gray-500">
          {t("rider.earnings")}: {formatPaise(o.riderEarningPaise)}
        </div>
      </Card>

      {accepted && o.status === "RIDER_ASSIGNED" && step("pickup", `📦 ${t("rider.confirmPickup")}`)}
      {accepted && o.status === "PICKED_UP" && step("start", `🛵 ${t("rider.startDelivery")}`, "yellow")}

      {accepted && o.status === "OUT_FOR_DELIVERY" && (
        <Card className="border-2 border-brand-green p-4">
          <ActionForm action={completeDeliveryAction} submitLabel={`✅ ${t("rider.complete")}`} submitClassName="w-full h-12 text-base" className="space-y-3">
            <input type="hidden" name="orderId" value={o.id} />
            <Field label={t("rider.enterOtp")} required>
              <Input name="otp" required inputMode="numeric" pattern="\d{4,6}" maxLength={6} autoComplete="one-time-code" className="text-center font-mono text-2xl tracking-[0.5em]" />
            </Field>
            {o.paymentMethod === "COD" && (
              <label className="flex items-center gap-2 rounded-lg bg-yellow-50 p-3 font-semibold">
                <input type="checkbox" name="codCollected" required className="h-5 w-5" /> {t("rider.cashCollected", { amount: formatPaise(o.totalPaise) })}
              </label>
            )}
            <Field label={t("rider.proofPhoto")}>
              <ProofPhotoInput />
            </Field>
            {o.otpAttempts > 0 && <p className="text-xs text-red-600">⚠️ {o.otpAttempts}/5</p>}
          </ActionForm>
        </Card>
      )}

      {a.status === "COMPLETED" && <Alert tone="green">✅ {t("status.DELIVERED")}</Alert>}

      {accepted && (o.status === "PICKED_UP" || o.status === "OUT_FOR_DELIVERY") && (
        <details className="rounded-xl border bg-white p-4">
          <summary className="cursor-pointer font-semibold text-red-700">⚠️ {t("rider.failDelivery")}</summary>
          <ActionForm action={riderStep} submitLabel={t("rider.failDelivery")} submitVariant="danger" confirm={`${t("rider.failDelivery")}?`} className="mt-3 space-y-2">
            <input type="hidden" name="orderId" value={o.id} />
            <input type="hidden" name="op" value="fail" />
            <Select name="reason" aria-label={t("rider.failReason")}>
              {(["CUSTOMER_UNAVAILABLE", "WRONG_ADDRESS", "REFUSED", "OTHER"] as const).map((r) => (
                <option key={r} value={r}>
                  {t(`rider.fail.${r}`)}
                </option>
              ))}
            </Select>
            <Input name="note" maxLength={200} placeholder="…" />
          </ActionForm>
        </details>
      )}
    </div>
  );
}
