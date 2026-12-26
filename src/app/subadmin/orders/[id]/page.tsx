import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { requireSubadmin } from "@/server/subadmin";
import { allowedNext } from "@/server/order-state";
import { logVendorCall, subadminOrderAction, subadminRiderAction } from "@/app/actions/subadmin";
import { ActionForm } from "@/components/action-form";
import { StatusBadge } from "@/components/status-badge";
import { CallLink, VendorContact } from "@/components/vendor-contact";
import { Card, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";

export const metadata = { title: "Order" };

export default async function SubadminOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireSubadmin(`/subadmin/orders/${id}`);
  const { t, lang } = await getT();
  const l = (en: string, hi: string) => pick(lang, en, hi);
  const o = await db.order.findUnique({
    where: { id },
    include: {
      items: true,
      customer: { select: { name: true, phone: true } },
      shop: {
        select: {
          name: true, nameHi: true, addressLine: true, landmark: true, contactPhone: true, townId: true,
          vendor: { select: { ownerName: true, user: { select: { phone: true, name: true } } } },
        },
      },
      rider: { select: { id: true, fullName: true, user: { select: { phone: true } } } },
      history: { orderBy: { createdAt: "asc" } },
      assignments: {
        where: { status: { in: ["OFFERED", "ACCEPTED", "PICKED_UP"] } },
        orderBy: { offeredAt: "desc" },
        include: { rider: { select: { fullName: true, user: { select: { phone: true } } } } },
      },
    },
  });
  if (!o || !o.placedAt) notFound();

  const assignable = ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP"].includes(o.status);
  const riderEditable = assignable || o.status === "RIDER_ASSIGNED";
  const [riders, logs] = await Promise.all([
    assignable
      ? db.deliveryProfile.findMany({
          where: { verificationStatus: "VERIFIED", active: true, user: { status: "ACTIVE" }, townId: o.shop.townId },
          select: { id: true, fullName: true, isOnline: true, user: { select: { phone: true } } },
          orderBy: [{ isOnline: "desc" }, { fullName: "asc" }],
        })
      : Promise.resolve([]),
    db.auditLog.findMany({ where: { entity: "order", entityId: o.id }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  const actorIds = [...new Set([...o.history.map((h) => h.actorId), ...logs.map((a) => a.actorId)].filter((x): x is string => !!x))];
  const actors = await db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } });
  const actorName = (actorId: string | null, role: string) => {
    const name = actors.find((a) => a.id === actorId)?.name;
    const label = role === "SUBADMIN" ? "Subadmin" : role === "ADMIN" ? "Super Admin" : role.charAt(0) + role.slice(1).toLowerCase();
    return name ? `${label} (${name})` : label;
  };
  const addr = (o.addressSnapshot ?? {}) as Record<string, string | null>;
  const next = allowedNext(o.status, user.role);
  const assignment = o.assignments[0];

  const outcomes: Record<string, string> = {
    CONFIRMED: l("Vendor confirmed the order", "वेंडर ने ऑर्डर की पुष्टि की"),
    PREPARING: l("Vendor is preparing", "वेंडर तैयार कर रहा है"),
    READY: l("Vendor says order is ready", "वेंडर के अनुसार ऑर्डर तैयार है"),
    UNAVAILABLE: l("Items unavailable", "सामान उपलब्ध नहीं है"),
    NO_ANSWER: l("No answer — call again", "जवाब नहीं मिला — फिर कॉल करें"),
    OTHER: l("Other", "अन्य"),
  };

  const hidden = (op: string) => (
    <>
      <input type="hidden" name="orderId" value={o.id} />
      <input type="hidden" name="from" value={o.status} />
      <input type="hidden" name="op" value={op} />
    </>
  );

  let primary: { op: string; label: string } | null = null;
  if (o.status === "PLACED") primary = { op: "accept", label: l("Accept order", "ऑर्डर स्वीकार करें") };
  else if (o.status === "ACCEPTED") primary = { op: "preparing", label: l("Mark as preparing", "तैयारी शुरू करें") };
  else if (o.status === "PREPARING") primary = { op: "ready", label: l("Mark ready for pickup", "पिकअप के लिए तैयार") };
  else if (o.status === "RIDER_ASSIGNED" && o.rider) primary = { op: "pickup", label: l("Mark as picked up", "पिकअप हो गया") };
  else if (o.status === "PICKED_UP" && o.rider) primary = { op: "start", label: l("Mark out for delivery", "डिलीवरी के लिए निकल गया") };

  const negative: { op: string; label: string }[] = [];
  if (o.status === "PLACED") negative.push({ op: "reject", label: l("Reject order", "ऑर्डर अस्वीकार करें") });
  if (o.status !== "CANCELLATION_REQUESTED" && next.includes("CANCELLED"))
    negative.push({ op: "cancel", label: l("Cancel order", "ऑर्डर रद्द करें") });
  if (next.includes("DELIVERY_FAILED") && o.rider)
    negative.push({ op: "fail", label: l("Mark delivery failed", "डिलीवरी विफल") });

  const internalLogs = logs.filter((a) => {
    const d = a.after as Record<string, unknown> | null;
    return a.action === "order.vendor_call" || !!d?.note;
  });

  return (
    <div className="max-w-6xl space-y-4">
      <Link href="/subadmin" className="inline-block text-sm font-semibold text-brand-green">← {l("All orders", "सभी ऑर्डर")}</Link>
      <PageHeader
        title={`${l("Order", "ऑर्डर")} #${o.orderNo}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={o.status} label={t(`status.${o.status}`)} />
            {formatDateTime(o.placedAt, lang)}
          </span>
        }
        actions={
          <>
            <Link href={`/invoice/${o.id}`} className="text-sm font-semibold text-brand-green">{l("Invoice", "इनवॉइस")}</Link>
            {user.role === "ADMIN" && <Link href={`/admin/orders/${o.id}`} className="text-sm font-semibold text-brand-green">Super Admin</Link>}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <Card className="p-4">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">{l("Vendor contact", "वेंडर संपर्क")}</h2>
            <VendorContact shop={o.shop} lang={lang} />
            <Link href={`/subadmin/vendors?shop=${o.shopId}`} className="mt-2 inline-block text-sm font-medium text-brand-green">
              {l("Manage vendor contact", "वेंडर संपर्क बदलें")}
            </Link>
          </Card>

          <Card className="p-4 text-sm">
            <h2 className="mb-2 font-bold">{l("Items to confirm with vendor", "वेंडर से पुष्टि करने वाले सामान")}</h2>
            <ul className="divide-y">
              {o.items.map((i) => (
                <li key={i.id} className="flex justify-between gap-3 py-2">
                  <span><b>{i.qty} ×</b> {pick(lang, i.nameSnapshot, i.nameHiSnapshot)} <span className="text-gray-500">({i.variantLabel})</span></span>
                  <span className="shrink-0">{formatPaise(i.lineTotalPaise)}</span>
                </li>
              ))}
            </ul>
            {o.instructions && <p className="mt-2 rounded-lg bg-yellow-50 p-2 font-medium">📝 {o.instructions}</p>}
            <dl className="mt-2 grid grid-cols-2 gap-1 border-t pt-2">
              <dt>{l("Items", "सामान")}</dt><dd className="text-right">{formatPaise(o.itemsTotalPaise)}</dd>
              <dt>{l("Delivery fee", "डिलीवरी शुल्क")}</dt><dd className="text-right">{formatPaise(o.deliveryFeePaise)}</dd>
              {o.discountPaise + o.promoCreditPaise > 0 && (
                <><dt>{l("Discount", "छूट")}</dt><dd className="text-right">− {formatPaise(o.discountPaise + o.promoCreditPaise)}</dd></>
              )}
              <dt className="font-bold">{l("Total", "कुल")}</dt><dd className="text-right font-bold">{formatPaise(o.totalPaise)}</dd>
              <dt>{l("Payment", "भुगतान")}</dt><dd className="text-right">{o.paymentMethod} · {o.paymentStatus}</dd>
            </dl>
          </Card>

          <Card className="space-y-2 p-4 text-sm">
            <h2 className="font-bold">{l("Customer", "ग्राहक")}</h2>
            <div className="font-semibold">{addr.contactName || o.customer.name || "—"}</div>
            <div className="text-gray-600">{[addr.house, addr.locality, addr.road, addr.landmark, addr.ward, addr.city, addr.pinCode].filter(Boolean).join(", ")}</div>
            <div className="flex flex-wrap gap-2">
              {addr.contactPhone && <CallLink phone={addr.contactPhone} />}
              {o.customer.phone !== addr.contactPhone && <CallLink phone={o.customer.phone} />}
            </div>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card className="space-y-3 p-4">
            <h2 className="font-bold">{l("Update order", "ऑर्डर अपडेट करें")}</h2>
            {o.status === "PLACED" && (
              <p className="text-sm text-gray-600">{l("Accept the order, then call the vendor to confirm the items.", "ऑर्डर स्वीकार करें, फिर सामान की पुष्टि के लिए वेंडर को कॉल करें।")}</p>
            )}
            {(o.rejectReason || o.cancelReason || o.failReason) && (
              <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{o.rejectReason || o.failReason || o.cancelReason}</p>
            )}
            {primary && (
              <ActionForm key={`${o.status}-${primary.op}`} action={subadminOrderAction} submitLabel={primary.label} submitClassName="w-full" className="space-y-2" resetOnSuccess>
                {hidden(primary.op)}
                <Field label={l("Internal note (optional)", "आंतरिक नोट (वैकल्पिक)")}>
                  <Input name="note" maxLength={500} placeholder={l("What did the vendor or delivery partner say?", "वेंडर या डिलीवरी पार्टनर ने क्या कहा?")} />
                </Field>
              </ActionForm>
            )}

            {o.status === "CANCELLATION_REQUESTED" && (
              <div className="space-y-2">
                <p className="text-sm font-medium">{l("The customer requested cancellation.", "ग्राहक ने ऑर्डर रद्द करने का अनुरोध किया है।")}</p>
                <div className="flex flex-wrap gap-2">
                  <ActionForm action={subadminOrderAction} submitLabel={l("Approve cancellation", "रद्द करने की अनुमति दें")} submitVariant="danger" confirm={l("Approve cancellation?", "रद्द करने की अनुमति दें?")}>
                    {hidden("approveCancel")}
                  </ActionForm>
                  <ActionForm action={subadminOrderAction} submitLabel={l("Decline cancellation", "अनुरोध अस्वीकार करें")} submitVariant="secondary">
                    {hidden("declineCancel")}
                  </ActionForm>
                </div>
              </div>
            )}

            {o.status === "OUT_FOR_DELIVERY" && o.rider && (
              <ActionForm action={subadminOrderAction} submitLabel={l("Mark as delivered", "डिलीवर हो गया")} className="space-y-2">
                {hidden("deliver")}
                <Field label={l("Customer's delivery OTP", "ग्राहक का डिलीवरी OTP")} required>
                  <Input name="otp" inputMode="numeric" autoComplete="off" required maxLength={6} />
                </Field>
                {o.paymentMethod === "COD" && (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="codCollected" required />
                    {l("Cash collected", "नकद प्राप्त हुआ")}: {formatPaise(o.totalPaise)}
                  </label>
                )}
              </ActionForm>
            )}

            {o.status === "READY_FOR_PICKUP" && (
              <p className="text-sm text-gray-600">{l("The order is ready. Assign a delivery partner below.", "ऑर्डर तैयार है। नीचे डिलीवरी पार्टनर चुनें।")}</p>
            )}

            {negative.map((n) => (
              <details key={n.op} className="rounded-lg border p-3">
                <summary className="cursor-pointer text-sm font-semibold text-red-700">{n.label}</summary>
                <ActionForm action={subadminOrderAction} submitLabel={n.label} submitVariant="danger" confirm={`${n.label}?`} className="mt-2 space-y-2">
                  {hidden(n.op)}
                  <Field label={l("Reason (visible to customer)", "कारण (ग्राहक को दिखेगा)")} required>
                    <Input name="reason" required minLength={3} maxLength={200} />
                  </Field>
                </ActionForm>
              </details>
            ))}
            {!primary && negative.length === 0 && o.status !== "CANCELLATION_REQUESTED" && o.status !== "READY_FOR_PICKUP" && o.status !== "OUT_FOR_DELIVERY" && (
              <p className="text-sm text-gray-600">{l("No further updates are needed.", "आगे किसी अपडेट की आवश्यकता नहीं है।")}</p>
            )}
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="font-bold">{l("Vendor call log", "वेंडर कॉल रिकॉर्ड")}</h2>
            <ActionForm action={logVendorCall} submitLabel={l("Save call", "कॉल सेव करें")} submitVariant="secondary" className="space-y-2" resetOnSuccess>
              <input type="hidden" name="orderId" value={o.id} />
              <Field label={l("Call outcome", "कॉल का परिणाम")}>
                <Select name="outcome" defaultValue="CONFIRMED">
                  {Object.entries(outcomes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </Field>
              <Field label={l("Internal note", "आंतरिक नोट")}>
                <Textarea name="note" maxLength={500} className="min-h-16" />
              </Field>
            </ActionForm>
            {internalLogs.length > 0 && (
              <ul className="divide-y border-t text-sm">
                {internalLogs.map((a) => {
                  const d = (a.after ?? {}) as Record<string, string | undefined>;
                  return (
                    <li key={a.id} className="py-2">
                      <div className="text-xs text-gray-500">{formatDateTime(a.createdAt, lang)} · {actorName(a.actorId, a.actorRole)}</div>
                      {d.outcome && <div className="font-semibold">{outcomes[d.outcome] ?? d.outcome}</div>}
                      {d.note && <div className="whitespace-pre-wrap break-words text-gray-700">{d.note}</div>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {(riderEditable || o.rider || assignment) && (
            <Card className="space-y-3 p-4 text-sm">
              <h2 className="font-bold">{l("Delivery partner", "डिलीवरी पार्टनर")}</h2>
              {assignment ? (
                <div className="space-y-2">
                  <div className="font-semibold">{assignment.rider.fullName} · {assignment.status === "OFFERED" ? l("Waiting for response", "जवाब का इंतज़ार") : assignment.status === "PICKED_UP" ? l("Picked up", "पिकअप हो गया") : l("Confirmed", "पुष्टि हो गई")}</div>
                  <CallLink phone={assignment.rider.user.phone} />
                </div>
              ) : o.rider ? (
                <div className="space-y-2"><div className="font-semibold">{o.rider.fullName}</div><CallLink phone={o.rider.user.phone} /></div>
              ) : (
                <p className="text-gray-600">{l("No delivery partner assigned", "कोई डिलीवरी पार्टनर नहीं चुना गया")}</p>
              )}

              {riderEditable && assignment?.status === "OFFERED" && (
                <ActionForm action={subadminRiderAction} submitLabel={l("Confirm delivery partner after calling", "कॉल के बाद डिलीवरी पार्टनर की पुष्टि करें")} submitVariant="secondary">
                  <input type="hidden" name="orderId" value={o.id} />
                  <input type="hidden" name="op" value="confirm" />
                  <input type="hidden" name="assignmentId" value={assignment.id} />
                </ActionForm>
              )}

              {assignable && (
                riders.length > 0 ? (
                  <ActionForm action={subadminRiderAction} submitLabel={assignment ? l("Offer to another partner", "दूसरे पार्टनर को भेजें") : l("Assign delivery partner", "डिलीवरी पार्टनर चुनें")} submitVariant="outline" className="space-y-2">
                    <input type="hidden" name="orderId" value={o.id} />
                    <input type="hidden" name="op" value="assign" />
                    <Field label={l("Delivery partner", "डिलीवरी पार्टनर")}>
                      <Select name="riderId" required defaultValue="">
                        <option value="" disabled>{l("Select a delivery partner", "डिलीवरी पार्टनर चुनें")}</option>
                        {riders.map((r) => (
                          <option key={r.id} value={r.id}>{r.fullName} · {r.isOnline ? l("Online", "ऑनलाइन") : l("Offline", "ऑफ़लाइन")}</option>
                        ))}
                      </Select>
                    </Field>
                  </ActionForm>
                ) : <p className="text-gray-600">{l("No verified delivery partners available", "कोई सत्यापित डिलीवरी पार्टनर उपलब्ध नहीं है")}</p>
              )}
              {riderEditable && (assignment || o.rider) && (
                <ActionForm action={subadminRiderAction} submitLabel={l("Remove delivery partner", "डिलीवरी पार्टनर हटाएँ")} submitVariant="secondary" confirm={l("Remove this delivery partner?", "इस डिलीवरी पार्टनर को हटाएँ?")}>
                  <input type="hidden" name="orderId" value={o.id} />
                  <input type="hidden" name="op" value="unassign" />
                </ActionForm>
              )}
            </Card>
          )}
        </div>
      </div>

      <Card className="p-4 text-sm">
        <h2 className="mb-2 font-bold">{l("Order timeline", "ऑर्डर टाइमलाइन")}</h2>
        <ol className="space-y-2">
          {o.history.map((h) => (
            <li key={h.id}>
              <span className="mr-2 text-xs text-gray-500">{formatDateTime(h.createdAt, lang)}</span>
              <b>{t(`status.${h.toStatus}`)}</b> · {actorName(h.actorId, h.actorRole)}
              {h.note && <span className="text-gray-600"> — {h.note}</span>}
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
