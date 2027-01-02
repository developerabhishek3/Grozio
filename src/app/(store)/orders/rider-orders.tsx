import Link from "next/link";
import type { OrderStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick, type Lang, type TFn } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { getRiderContext } from "@/server/rider";
import { ActionForm } from "@/components/action-form";
import { StatusBadge } from "@/components/status-badge";
import { Badge, Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { respondOffer } from "@/app/actions/delivery";
import { RiderOrdersRefresh } from "@/components/store/rider-orders-refresh";

export async function RiderOrdersPage() {
  const { rider } = await getRiderContext("/orders");
  const { t, lang } = await getT();
  const include = {
    order: { include: { shop: { select: { name: true, nameHi: true, addressLine: true } }, items: { select: { qty: true } } } },
  } as const;
  const [offers, active, recent] = await Promise.all([
    db.deliveryAssignment.findMany({ where: { riderId: rider.id, status: "OFFERED" }, include, orderBy: { offeredAt: "asc" } }),
    db.deliveryAssignment.findMany({ where: { riderId: rider.id, status: { in: ["ACCEPTED", "PICKED_UP"] } }, include, orderBy: { offeredAt: "asc" } }),
    db.deliveryAssignment.findMany({
      where: { riderId: rider.id, status: { in: ["COMPLETED", "FAILED", "DECLINED", "CANCELLED"] } },
      include,
      orderBy: { offeredAt: "desc" },
      take: 30,
    }),
  ]);
  const signature = [...offers, ...active].map((a) => `${a.id}:${a.status}:${a.order.status}`).sort().join(",");
  const empty = offers.length + active.length + recent.length === 0;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <RiderOrdersRefresh signature={signature} />
      <PageHeader
        title={t("rider.ordersTitle")}
        subtitle={rider.isOnline ? t("rider.online") : t("rider.offline")}
        actions={
          <LinkButton href="/delivery" variant="secondary" size="sm">
            {t("rider.portal")}
          </LinkButton>
        }
      />

      {empty ? (
        <EmptyState icon="🛵" title={t("rider.ordersEmpty")}>
          <p className="mb-3 text-sm text-gray-600">{t("rider.ordersEmptyBody")}</p>
          <LinkButton href="/delivery">{t("rider.goOnline")}</LinkButton>
        </EmptyState>
      ) : (
        <>
          <JobSection title={t("rider.newRequests")} empty={offers.length === 0 ? (rider.isOnline ? t("common.none") : t("rider.offline")) : null}>
            {offers.map((a) => (
              <OfferCard key={a.id} assignment={a} lang={lang} t={t} />
            ))}
          </JobSection>
          <JobSection title={t("rider.active")} empty={active.length === 0 ? t("common.none") : null}>
            {active.map((a) => (
              <JobCard key={a.id} assignment={a} lang={lang} t={t} />
            ))}
          </JobSection>
          <JobSection title={t("rider.recent")} empty={recent.length === 0 ? t("common.none") : null}>
            {recent.map((a) => (
              <JobCard key={a.id} assignment={a} lang={lang} t={t} />
            ))}
          </JobSection>
        </>
      )}
    </div>
  );
}

function JobSection({ title, empty, children }: { title: string; empty: string | null; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 font-bold">{title}</h2>
      {empty ? <p className="text-sm text-gray-500">{empty}</p> : <div className="space-y-3">{children}</div>}
    </section>
  );
}

type Job = {
  id: string;
  status: string;
  offeredAt: Date;
  completedAt: Date | null;
  order: {
    id: string;
    orderNo: string;
    status: OrderStatus;
    paymentMethod: string;
    totalPaise: number;
    riderEarningPaise: number;
    distanceKm: number;
    addressSnapshot: unknown;
    shop: { name: string; nameHi: string | null; addressLine: string };
    items: { qty: number }[];
  };
};

function dropLine(snapshot: unknown) {
  const addr = snapshot as Record<string, string | null>;
  return [addr.house, addr.locality, addr.landmark, addr.city].filter(Boolean).join(", ");
}

function itemCount(items: { qty: number }[]) {
  return items.reduce((sum, item) => sum + item.qty, 0);
}

function OfferCard({ assignment, lang, t }: { assignment: Job; lang: Lang; t: TFn }) {
  return (
    <Card className="border-2 border-brand-yellow p-4">
      <JobSummary assignment={assignment} lang={lang} t={t} />
      <div className="mt-3 flex gap-2">
        <ActionForm action={respondOffer} submitLabel={`✓ ${t("rider.accept")}`} submitClassName="flex-1">
          <input type="hidden" name="assignmentId" value={assignment.id} />
          <input type="hidden" name="accept" value="1" />
        </ActionForm>
        <ActionForm action={respondOffer} submitLabel={t("rider.decline")} submitVariant="secondary">
          <input type="hidden" name="assignmentId" value={assignment.id} />
          <input type="hidden" name="accept" value="0" />
        </ActionForm>
      </div>
      <Link href={`/delivery/assignments/${assignment.order.id}`} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-brand-green">
        {t("rider.openJob")} →
      </Link>
    </Card>
  );
}

function JobCard({ assignment, lang, t }: { assignment: Job; lang: Lang; t: TFn }) {
  return (
    <Link href={`/delivery/assignments/${assignment.order.id}`} className="block rounded-xl border border-gray-200 bg-white p-4 hover:border-brand-green">
      <JobSummary assignment={assignment} lang={lang} t={t} />
      <div className="mt-3 text-sm font-semibold text-brand-green">{t("rider.openJob")} →</div>
    </Link>
  );
}

function JobSummary({ assignment, lang, t }: { assignment: Job; lang: Lang; t: TFn }) {
  const o = assignment.order;
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-mono font-bold">#{o.orderNo}</div>
          <div className="text-xs text-gray-500">{formatDateTime(assignment.completedAt ?? assignment.offeredAt, lang)}</div>
        </div>
        <StatusBadge status={o.status} label={t(`status.${o.status}`)} />
      </div>
      <div className="mt-2 space-y-1 text-sm">
        <div>
          🏪 <b>{t("rider.pickup")}:</b> {pick(lang, o.shop.name, o.shop.nameHi)} — {o.shop.addressLine}
        </div>
        <div>
          🏠 <b>{t("rider.drop")}:</b> {dropLine(o.addressSnapshot) || "—"} · {o.distanceKm.toFixed(1)} km
        </div>
        <div className="text-gray-600">
          {t("rider.itemsCount", { n: itemCount(o.items) })} · {o.paymentMethod === "COD" ? `💵 COD ${formatPaise(o.totalPaise)}` : `✅ ${t("rider.prepaid")}`}
        </div>
      </div>
      <div className="mt-2">
        <Badge tone="green">{formatPaise(o.riderEarningPaise)}</Badge>
      </div>
    </>
  );
}
