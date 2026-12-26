import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { haversineKm } from "@/lib/geo";
import { formatPaise } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { allowedNext } from "@/server/order-state";
import { ActionForm } from "@/components/action-form";
import { LiveTrackingMap } from "@/components/live-tracking-map";
import { StatusBadge } from "@/components/status-badge";
import { Badge, Card, Field, Input, PageHeader, Select, Table, Td, Textarea } from "@/components/ui";
import { adminAssignRider, adminEditOrderAction, adminOrderTransition, adminRefundOrder } from "@/app/actions/admin";

export const metadata = { title: "Order" };

export default async function AdminOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const o = await db.order.findUnique({
    where: { id },
    include: {
      items: true,
      shop: true,
      customer: true,
      rider: { include: { user: { select: { phone: true } } } },
      history: { orderBy: { createdAt: "asc" } },
      payments: { include: { events: { orderBy: { createdAt: "asc" } } }, orderBy: { createdAt: "asc" } },
      refunds: { orderBy: { createdAt: "desc" } },
      assignments: { include: { rider: { select: { fullName: true } } }, orderBy: { offeredAt: "desc" } },
      review: true,
      tickets: { select: { id: true, subject: true, status: true } },
    },
  });
  if (!o) notFound();
  const addr = o.addressSnapshot as Record<string, string | null>;
  const next = allowedNext(o.status, "ADMIN").filter((s) => s !== "REFUND_INITIATED" && s !== "REFUNDED");
  const assignable = ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "RIDER_ASSIGNED"].includes(o.status);
  const riders = assignable
    ? (await db.deliveryProfile.findMany({ where: { verificationStatus: "VERIFIED", active: true, user: { status: "ACTIVE" } }, include: { _count: { select: { assignments: { where: { status: { in: ["OFFERED", "ACCEPTED", "PICKED_UP"] } } } } } } })).sort(
        (a, b) => Number(b.isOnline) - Number(a.isOnline) || (a.lastLat != null && b.lastLat != null ? haversineKm(a.lastLat, a.lastLng!, o.shop.lat, o.shop.lng) - haversineKm(b.lastLat, b.lastLng!, o.shop.lat, o.shop.lng) : 0),
      )
    : [];
  const paid = o.payments.reduce((s, p) => s + (["CAPTURED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.status) ? p.amountPaise - p.refundedPaise : 0), 0);

  return (
    <div className="max-w-6xl space-y-4">
      <PageHeader
        title={`Order #${o.orderNo}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={o.status} label={o.status.replaceAll("_", " ")} /> {o.paymentMethod} · payment {o.paymentStatus} · created {formatDateTime(o.createdAt)}
            <Link href={`/invoice/${o.id}`} className="text-brand-green">
              invoice
            </Link>
            {o.placedAt && (
              <Link href={`/subadmin/orders/${o.id}`} className="text-brand-green">
                vendor contacts & call log
              </Link>
            )}
          </span>
        }
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 text-sm">
          <h2 className="mb-1 font-bold">Customer</h2>
          <Link href={`/admin/customers/${o.customerId}`} className="font-semibold text-brand-green">
            {o.customer.name ?? "—"}
          </Link>{" "}
          · {o.customer.phone}
          <div className="mt-2">
            <b>{addr.contactName}</b> · {addr.contactPhone}
            <div>{[addr.house, addr.locality, addr.road, addr.landmark, addr.ward, addr.city, addr.pinCode].filter(Boolean).join(", ")}</div>
            {o.instructions && <div className="mt-1 text-gray-600">📝 {o.instructions}</div>}
          </div>
        </Card>
        <Card className="p-4 text-sm">
          <h2 className="mb-1 font-bold">Shop</h2>
          <Link href={`/admin/shops/${o.shopId}`} className="font-semibold text-brand-green">
            {o.shop.name}
          </Link>
          <div>{o.shop.addressLine}</div>
          <div className="text-gray-600">{o.shop.contactPhone ?? ""}</div>
          {o.acceptDeadline && o.status === "PLACED" && <div className="mt-1 font-semibold text-red-600">Accept by {formatDateTime(o.acceptDeadline)}</div>}
        </Card>
        <Card className="p-4 text-sm">
          <h2 className="mb-1 font-bold">Delivery</h2>
          {o.rider ? (
            <>
              <Link href={`/admin/delivery/${o.rider.id}`} className="font-semibold text-brand-green">
                {o.rider.fullName}
              </Link>{" "}
              · {o.rider.user.phone}
            </>
          ) : (
            "No rider"
          )}
          <div>
            {o.distanceKm.toFixed(1)} km · ETA {o.etaMinutes} min · OTP <span className="font-mono">{o.deliveryOtp}</span> ({o.otpAttempts} wrong)
          </div>
          {o.codCollectedPaise != null && <div>COD collected {formatPaise(o.codCollectedPaise)}</div>}
        </Card>
      </div>

      <LiveTrackingMap
        orderId={o.id}
        height={400}
        initial={{
          status: o.status,
          shop: { lat: o.shop.lat, lng: o.shop.lng, name: o.shop.name, nameHi: o.shop.nameHi },
          drop: { lat: o.dropLat, lng: o.dropLng },
          rider: o.rider
            ? {
                name: o.rider.fullName,
                lat: o.rider.lastLat,
                lng: o.rider.lastLng,
                lastSeenAt: o.rider.lastSeenAt?.toISOString() ?? null,
              }
            : null,
        }}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 text-sm">
          <h2 className="mb-2 font-bold">Items & amounts</h2>
          <ul className="divide-y">
            {o.items.map((i) => (
              <li key={i.id} className="flex justify-between py-1">
                <span>
                  {i.qty} × {i.nameSnapshot} ({i.variantLabel}) · GST {i.taxRateBps / 100}%
                </span>
                <span>{formatPaise(i.lineTotalPaise)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 border-t pt-2">
            <dt>Items</dt>
            <dd className="text-right">{formatPaise(o.itemsTotalPaise)}</dd>
            <dt>Delivery fee</dt>
            <dd className="text-right">{formatPaise(o.deliveryFeePaise)}</dd>
            <dt>Discount {o.couponCode && `(${o.couponCode})`}</dt>
            <dd className="text-right">− {formatPaise(o.discountPaise)}</dd>
            <dt>Promo credit</dt>
            <dd className="text-right">− {formatPaise(o.promoCreditPaise)}</dd>
            <dt className="font-bold">Customer total</dt>
            <dd className="text-right font-bold">{formatPaise(o.totalPaise)}</dd>
            <dt>Commission ({o.commissionBps / 100}%)</dt>
            <dd className="text-right">{formatPaise(o.commissionPaise)}</dd>
            <dt>Vendor payable</dt>
            <dd className="text-right">{formatPaise(o.vendorPayablePaise)}</dd>
            <dt>Rider earning</dt>
            <dd className="text-right">{formatPaise(o.riderEarningPaise)}</dd>
            <dt>Net paid online</dt>
            <dd className="text-right">{formatPaise(paid)}</dd>
          </dl>
        </Card>
        <Card className="p-4 text-sm">
          <h2 className="mb-2 font-bold">Timeline</h2>
          <ol className="space-y-1">
            {o.history.map((h) => (
              <li key={h.id}>
                <span className="text-xs text-gray-500">{formatDateTime(h.createdAt)}</span> <b>{h.toStatus}</b> · {h.actorRole}
                {h.note && <span className="text-gray-600"> — {h.note}</span>}
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Card className="space-y-4 p-4">
        <h2 className="font-bold">Actions</h2>
        {o.status === "CANCELLATION_REQUESTED" && (
          <div className="flex gap-2">
            {(["approveCancel", "declineCancel"] as const).map((op) => (
              <ActionForm key={op} action={adminOrderTransition} submitLabel={op === "approveCancel" ? "Approve cancellation" : "Decline cancellation"} submitVariant={op === "approveCancel" ? "danger" : "secondary"}>
                <input type="hidden" name="orderId" value={o.id} />
                <input type="hidden" name="op" value={op} />
              </ActionForm>
            ))}
          </div>
        )}
        {next.length > 0 && (
          <ActionForm action={adminOrderTransition} submitLabel="Change status" confirm="Change this order's status?" className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="orderId" value={o.id} />
            <Field label="Move to">
              <Select name="to">
                {next.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </Field>
            <Field label="Reason / note">
              <Input name="reason" maxLength={200} className="w-64" />
            </Field>
          </ActionForm>
        )}
        {assignable && (
          <div className="flex flex-wrap items-end gap-2">
            <ActionForm action={adminAssignRider} submitLabel={o.riderId ? "Reassign rider" : "Assign rider"} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="orderId" value={o.id} />
              <Field label="Rider">
                <Select name="riderId" required>
                  {riders.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.isOnline ? "🟢" : "⚪"} {r.fullName} · {r._count.assignments} active
                      {r.lastLat != null ? ` · ${haversineKm(r.lastLat, r.lastLng!, o.shop.lat, o.shop.lng).toFixed(1)} km` : ""}
                    </option>
                  ))}
                </Select>
              </Field>
            </ActionForm>
            {o.riderId && (
              <ActionForm action={adminOrderTransition} submitLabel="Unassign rider" submitVariant="secondary">
                <input type="hidden" name="orderId" value={o.id} />
                <input type="hidden" name="op" value="unassign" />
              </ActionForm>
            )}
          </div>
        )}
        {!["PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED", "REFUNDED"].includes(o.status) && (
          <details>
            <summary className="cursor-pointer text-sm font-semibold">Edit delivery details (audited)</summary>
            <ActionForm action={adminEditOrderAction} submitLabel="Save changes" className="mt-2 grid gap-2 sm:grid-cols-3">
              <input type="hidden" name="orderId" value={o.id} />
              <Field label="Landmark">
                <Input name="landmark" defaultValue={addr.landmark ?? ""} />
              </Field>
              <Field label="Receiver phone">
                <Input name="contactPhone" defaultValue={addr.contactPhone ?? ""} />
              </Field>
              <Field label="Instructions">
                <Textarea name="instructions" defaultValue={o.instructions ?? ""} className="min-h-10" />
              </Field>
            </ActionForm>
          </details>
        )}
        <details>
          <summary className="cursor-pointer text-sm font-semibold">Issue refund</summary>
          <ActionForm action={adminRefundOrder} submitLabel="Refund" submitVariant="danger" confirm="Issue this refund?" className="mt-2 flex flex-wrap items-end gap-2">
            <input type="hidden" name="orderId" value={o.id} />
            <Field label="Amount ₹">
              <Input name="amount" type="number" step="0.01" min="1" max={o.totalPaise / 100} defaultValue={o.totalPaise / 100} className="w-32" />
            </Field>
            <Field label="Reason">
              <Input name="reason" required minLength={3} className="w-64" />
            </Field>
            <label className="flex items-center gap-1 pb-2 text-sm">
              <input type="checkbox" name="chargeVendor" /> Recover from vendor
            </label>
          </ActionForm>
          <p className="mt-1 text-xs text-gray-500">Online payments are refunded via the gateway. COD orders create a manual refund to complete from Refunds.</p>
        </details>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <h2 className="mb-2 font-bold">Payments</h2>
          {o.payments.map((p) => (
            <Card key={p.id} className="mb-2 p-3 text-xs">
              <div className="flex justify-between text-sm">
                <b>
                  {p.provider} · {p.method ?? "—"}
                </b>
                <Badge tone={p.status === "CAPTURED" ? "green" : p.status === "FAILED" ? "red" : "gray"}>{p.status}</Badge>
              </div>
              <div>
                {formatPaise(p.amountPaise)} · refunded {formatPaise(p.refundedPaise)} {p.gatewayFeePaise != null && `· fee ${formatPaise(p.gatewayFeePaise)}`}
              </div>
              <div className="font-mono">
                {p.gatewayOrderId} {p.gatewayPaymentId}
              </div>
              {p.errorDescription && <div className="text-red-600">{p.errorDescription}</div>}
              <ul className="mt-1 text-gray-600">
                {p.events.map((e) => (
                  <li key={e.id}>
                    {formatDateTime(e.createdAt)} · {e.type} ({e.source}) {e.fromStatus && `${e.fromStatus}→${e.toStatus}`}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
          {o.refunds.length > 0 && (
            <Table head={["Refund", "Amount", "Status", "Reason"]}>
              {o.refunds.map((r) => (
                <tr key={r.id}>
                  <Td>{formatDateTime(r.createdAt)}</Td>
                  <Td>{formatPaise(r.amountPaise)}</Td>
                  <Td>{r.status}</Td>
                  <Td className="text-xs">
                    {r.reason} {r.notes}
                  </Td>
                </tr>
              ))}
            </Table>
          )}
        </div>
        <div>
          <h2 className="mb-2 font-bold">Rider assignments</h2>
          <Table head={["Rider", "Mode", "Status", "Offered", "Notes"]}>
            {o.assignments.map((a) => (
              <tr key={a.id}>
                <Td>{a.rider.fullName}</Td>
                <Td>{a.mode}</Td>
                <Td>{a.status}</Td>
                <Td>{formatDateTime(a.offeredAt)}</Td>
                <Td className="text-xs">
                  {a.declineReason ?? a.failReason ?? ""}
                  {a.proofPhotoKey && (
                    <a href={`/api/files/${a.proofPhotoKey}`} target="_blank" rel="noreferrer" className="ml-1 text-brand-green">
                      proof
                    </a>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
          {o.review && (
            <Card className="mt-3 p-3 text-sm">
              Review: 🏪 {"★".repeat(o.review.shopRating)} {o.review.deliveryRating && `· 🛵 ${"★".repeat(o.review.deliveryRating)}`} {o.review.comment}
            </Card>
          )}
          {o.tickets.map((t) => (
            <Link key={t.id} href={`/admin/support?ticket=${t.id}`} className="mt-2 block text-sm text-brand-green">
              💬 {t.subject} ({t.status})
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
