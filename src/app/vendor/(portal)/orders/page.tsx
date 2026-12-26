import Link from "next/link";
import type { OrderStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { getVendorContext } from "@/server/vendor";
import { StatusBadge } from "@/components/status-badge";
import { Badge, Card, EmptyState, PageHeader, cn } from "@/components/ui";

const TABS: Record<string, OrderStatus[] | null> = {
  new: ["PLACED", "CANCELLATION_REQUESTED"],
  active: ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "RIDER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY"],
  history: null,
};

export default async function VendorOrders({ searchParams }: { searchParams: Promise<{ tab?: string; focus?: string }> }) {
  const sp = await searchParams;
  const { shop } = await getVendorContext("/vendor/orders");
  const { t, lang } = await getT();
  const tab = sp.tab && sp.tab in TABS ? sp.tab : "new";
  const statuses = TABS[tab];
  const where: Prisma.OrderWhereInput = { shopId: shop.id, placedAt: { not: null }, ...(statuses ? { status: { in: statuses } } : {}) };
  if (sp.focus) where.id = sp.focus;
  const [orders, counts] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { placedAt: statuses ? "asc" : "desc" },
      take: statuses ? 100 : 50,
      include: { items: true, rider: { select: { fullName: true } } },
    }),
    Promise.all(Object.values(TABS).map((s) => (s ? db.order.count({ where: { shopId: shop.id, status: { in: s } } }) : Promise.resolve(null)))),
  ]);
  const tabLabel = { new: t("vendor.pending"), active: t("vendor.accepted"), history: t("vendor.history") } as Record<string, string>;

  return (
    <div>
      <PageHeader
        title={t("vendor.orders")}
        subtitle={pick(lang, "DwaarTak processes these orders and will call you to confirm details. You can view the latest status here.", "DwaarTak इन ऑर्डर को प्रोसेस करता है और जानकारी की पुष्टि के लिए आपको कॉल करेगा। आप यहाँ नवीनतम स्थिति देख सकते हैं।")}
      />
      <div className="mb-4 flex gap-2">
        {Object.keys(TABS).map((k, i) => (
          <Link key={k} href={`/vendor/orders?tab=${k}`} className={cn("rounded-full px-4 py-1.5 text-sm font-semibold", tab === k && !sp.focus ? "bg-brand-green text-white" : "border bg-white")}>
            {tabLabel[k]} {counts[i] !== null && <span className="ml-1 opacity-80">({counts[i]})</span>}
          </Link>
        ))}
      </div>
      {orders.length === 0 ? (
        <EmptyState icon="📦" title={t("common.none")} />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {orders.map((o) => {
            const a = o.addressSnapshot as Record<string, string | null>;
            return (
              <Card key={o.id} className={cn("p-4", o.status === "PLACED" && "border-2 border-brand-yellow", o.status === "CANCELLATION_REQUESTED" && "border-2 border-red-400")}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold">#{o.orderNo}</span>
                    <span className="ml-2 text-xs text-gray-500">{formatDateTime(o.placedAt, lang)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={o.status} label={t(`status.${o.status}`)} />
                  </div>
                </div>
                <ul className="mt-2 divide-y text-sm">
                  {o.items.map((i) => (
                    <li key={i.id} className="flex justify-between py-1">
                      <span>
                        <b>{i.qty} ×</b> {pick(lang, i.nameSnapshot, i.nameHiSnapshot)} <span className="text-gray-500">({i.variantLabel})</span>
                      </span>
                      <span>{formatPaise(i.lineTotalPaise)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 grid grid-cols-3 gap-2 rounded-lg bg-gray-50 p-2 text-xs">
                  <div>
                    {t("cart.itemsTotal")}
                    <div className="text-sm font-bold">{formatPaise(o.itemsTotalPaise)}</div>
                  </div>
                  <div>
                    {t("vendor.commission")}
                    <div className="text-sm font-bold">− {formatPaise(o.commissionPaise)}</div>
                  </div>
                  <div>
                    {t("vendor.netPayable")}
                    <div className="text-sm font-bold text-brand-green">{formatPaise(o.vendorPayablePaise)}</div>
                  </div>
                </div>
                <div className="mt-2 space-y-0.5 text-xs text-gray-600">
                  <div>
                    📍 {t("vendor.customerAddress")}: {[a.locality, a.landmark].filter(Boolean).join(", ")} · {o.distanceKm.toFixed(1)} km
                  </div>
                  <div>
                    💳 <Badge tone={o.paymentMethod === "COD" ? "yellow" : "green"}>{o.paymentMethod === "COD" ? "COD" : t("pay.CAPTURED")}</Badge>
                  </div>
                  {o.instructions && (
                    <div className="font-semibold text-gray-800">
                      📝 {t("vendor.customerNote")}: {o.instructions}
                    </div>
                  )}
                  {o.rider && (
                    <div>
                      🛵 {t("vendor.riderAssigned")}: {o.rider.fullName}
                    </div>
                  )}
                  {o.status === "CANCELLATION_REQUESTED" && <div className="font-semibold text-red-700">↩ {o.cancelReason}</div>}
                  {(o.rejectReason || (o.status === "CANCELLED" && o.cancelReason)) && <div className="text-red-700">{o.rejectReason ?? o.cancelReason}</div>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
