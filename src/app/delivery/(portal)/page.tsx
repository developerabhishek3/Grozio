import Link from "next/link";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { startOfIstDay } from "@/lib/time";
import { riderBalance } from "@/server/services/ledger";
import { getRiderContext } from "@/server/rider";
import { ActionForm } from "@/components/action-form";
import { StatusBadge } from "@/components/status-badge";
import { Alert, Badge, Card, EmptyState, Stat } from "@/components/ui";
import { respondOffer } from "@/app/actions/delivery";
import { OnlineToggle } from "./rider-client";

export default async function RiderDashboard({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const sp = await searchParams;
  const { rider } = await getRiderContext();
  const { t, lang } = await getT();
  const today = startOfIstDay();
  const include = { order: { include: { shop: true, items: { select: { qty: true } } } } } as const;
  const [offers, active, todayDone, todayEarn, bal] = await Promise.all([
    db.deliveryAssignment.findMany({ where: { riderId: rider.id, status: "OFFERED" }, include, orderBy: { offeredAt: "asc" } }),
    db.deliveryAssignment.findMany({ where: { riderId: rider.id, status: { in: ["ACCEPTED", "PICKED_UP"] } }, include, orderBy: { offeredAt: "asc" } }),
    db.deliveryAssignment.count({ where: { riderId: rider.id, status: "COMPLETED", completedAt: { gte: today } } }),
    db.ledgerEntry.aggregate({ where: { account: "RIDER", riderId: rider.id, type: { in: ["RIDER_EARNING", "RIDER_INCENTIVE"] }, createdAt: { gte: today } }, _sum: { amountPaise: true } }),
    riderBalance(rider.id),
  ]);
  const verified = rider.verificationStatus === "VERIFIED" && rider.active;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {sp.done && <Alert tone="green">✅ {t("status.DELIVERED")}</Alert>}
      <OnlineToggle online={rider.isOnline} disabled={!verified} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={t("rider.todayCompleted")} value={todayDone} />
        <Stat label={t("rider.todayEarnings")} value={formatPaise(todayEarn._sum.amountPaise ?? 0)} tone="green" />
        <Stat label={t("rider.pendingEarnings")} value={formatPaise(bal.earnings - bal.paidOut)} />
        <Stat label={t("rider.codToDeposit")} value={formatPaise(bal.codHeld)} tone={bal.codHeld > 0 ? "yellow" : undefined} />
      </div>

      <section>
        <h2 className="mb-2 font-bold">🔔 {t("rider.newRequests")}</h2>
        {offers.length === 0 ? (
          <p className="text-sm text-gray-500">{rider.isOnline ? t("common.none") : t("rider.offline")}</p>
        ) : (
          <div className="space-y-3">
            {offers.map((a) => {
              const addr = a.order.addressSnapshot as Record<string, string | null>;
              return (
                <Card key={a.id} className="border-2 border-brand-yellow p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold">#{a.order.orderNo}</span>
                    <Badge tone="green">{formatPaise(a.order.riderEarningPaise)}</Badge>
                  </div>
                  <div className="mt-2 text-sm">
                    <div>
                      🏪 <b>{t("rider.pickup")}:</b> {pick(lang, a.order.shop.name, a.order.shop.nameHi)} — {a.order.shop.addressLine}
                    </div>
                    <div>
                      🏠 <b>{t("rider.drop")}:</b> {[addr.locality, addr.landmark].filter(Boolean).join(", ")} · {a.order.distanceKm.toFixed(1)} km
                    </div>
                    <div className="text-gray-600">
                      {t("rider.itemsCount", { n: a.order.items.reduce((s, i) => s + i.qty, 0) })} · {a.order.paymentMethod === "COD" ? `💵 COD ${formatPaise(a.order.totalPaise)}` : "✅ Prepaid"}
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <ActionForm action={respondOffer} submitLabel={`✓ ${t("rider.accept")}`} submitClassName="flex-1">
                      <input type="hidden" name="assignmentId" value={a.id} />
                      <input type="hidden" name="accept" value="1" />
                    </ActionForm>
                    <ActionForm action={respondOffer} submitLabel={t("rider.decline")} submitVariant="secondary">
                      <input type="hidden" name="assignmentId" value={a.id} />
                      <input type="hidden" name="accept" value="0" />
                    </ActionForm>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-bold">🛵 {t("rider.active")}</h2>
        {active.length === 0 ? (
          <EmptyState icon="🛵" title={t("common.none")} />
        ) : (
          <div className="space-y-2">
            {active.map((a) => (
              <Link key={a.id} href={`/delivery/assignments/${a.orderId}`} className="flex items-center justify-between rounded-xl border bg-white p-4">
                <div>
                  <div className="font-mono font-bold">#{a.order.orderNo}</div>
                  <div className="text-sm text-gray-600">{pick(lang, a.order.shop.name, a.order.shop.nameHi)}</div>
                </div>
                <StatusBadge status={a.order.status} label={t(`status.${a.order.status}`)} />
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
