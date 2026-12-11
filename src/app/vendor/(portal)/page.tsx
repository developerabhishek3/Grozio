import Link from "next/link";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { formatDateTime, startOfIstDay, startOfIstMonth } from "@/lib/time";
import { vendorBalance } from "@/server/services/ledger";
import { getVendorContext } from "@/server/vendor";
import { StatusBadge } from "@/components/status-badge";
import { Alert, Card, PageHeader, Stat, Table, Td } from "@/components/ui";

export default async function VendorDashboard({ searchParams }: { searchParams: Promise<{ registered?: string }> }) {
  const sp = await searchParams;
  const { shop } = await getVendorContext();
  const { t, lang } = await getT();
  const today = startOfIstDay();
  const month = startOfIstMonth();

  const [todayCount, pending, inProgress, completedToday, monthAgg, productCount, outOfStock, lowStock, recent, balance] = await Promise.all([
    db.order.count({ where: { shopId: shop.id, placedAt: { gte: today } } }),
    db.order.count({ where: { shopId: shop.id, status: "PLACED" } }),
    db.order.count({ where: { shopId: shop.id, status: { in: ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "RIDER_ASSIGNED"] } } }),
    db.order.count({ where: { shopId: shop.id, status: "DELIVERED", deliveredAt: { gte: today } } }),
    db.order.aggregate({ where: { shopId: shop.id, status: "DELIVERED", deliveredAt: { gte: month } }, _sum: { itemsTotalPaise: true, commissionPaise: true, vendorPayablePaise: true } }),
    db.product.count({ where: { shopId: shop.id, active: true } }),
    db.productVariant.count({ where: { product: { shopId: shop.id, active: true }, active: true, stock: 0 } }),
    db.productVariant.findMany({
      where: { product: { shopId: shop.id, active: true }, active: true, stock: { gt: 0, lte: 5 } },
      include: { product: { select: { name: true, nameHi: true } } },
      take: 8,
      orderBy: { stock: "asc" },
    }),
    db.order.findMany({ where: { shopId: shop.id, placedAt: { not: null } }, orderBy: { placedAt: "desc" }, take: 8 }),
    vendorBalance(shop.id),
  ]);

  return (
    <div className="space-y-4">
      {sp.registered && <Alert tone="green">✅ {t("vreg.submitted")}</Alert>}
      <PageHeader title={t("vendor.dashboard")} subtitle={pick(lang, shop.name, shop.nameHi)} />
      {pending > 0 && (
        <Link href="/vendor/orders" className="block rounded-xl bg-brand-yellow p-4 text-lg font-bold">
          🔔 {pending} × {t("vendor.newOrder")} →
        </Link>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t("vendor.todayOrders")} value={todayCount} />
        <Stat label={t("vendor.pending")} value={pending} tone={pending ? "yellow" : undefined} />
        <Stat label={t("vendor.accepted")} value={inProgress} />
        <Stat label={t("vendor.completed")} value={completedToday} tone="green" />
        <Stat label={`${t("vendor.totalSales")} (${pick(lang, "this month", "इस माह")})`} value={formatPaise(monthAgg._sum.itemsTotalPaise ?? 0)} />
        <Stat label={t("vendor.commission")} value={formatPaise(monthAgg._sum.commissionPaise ?? 0)} hint={`${shop.commissionBps / 100}%`} />
        <Stat label={t("vendor.balance")} value={formatPaise(balance.balance)} tone="green" />
        <Stat label={t("vendor.rating")} value={shop.ratingCount ? `★ ${shop.ratingAvg.toFixed(1)}` : "—"} hint={`${shop.ratingCount}`} />
        <Stat label={t("vendor.productCount")} value={productCount} />
        <Stat label={t("vendor.outOfStock")} value={outOfStock} tone={outOfStock ? "red" : undefined} />
      </div>

      {lowStock.length > 0 && (
        <Card className="p-4">
          <h2 className="mb-2 font-bold">⚠️ {t("vendor.lowStock")}</h2>
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {lowStock.map((v) => (
              <li key={v.id}>
                {pick(lang, v.product.name, v.product.nameHi)} ({v.label}) — <b>{v.stock}</b>
              </li>
            ))}
          </ul>
          <Link href="/vendor/inventory" className="mt-2 inline-block text-sm font-semibold text-brand-green">
            {t("vendor.updateStock")} →
          </Link>
        </Card>
      )}

      <div>
        <h2 className="mb-2 font-bold">{t("vendor.history")}</h2>
        <Table head={["#", t("common.date"), t("common.status"), t("common.total")]}>
          {recent.map((o) => (
            <tr key={o.id}>
              <Td>
                <Link href={`/vendor/orders?focus=${o.id}`} className="font-semibold text-brand-green">
                  {o.orderNo}
                </Link>
              </Td>
              <Td>{formatDateTime(o.placedAt, lang)}</Td>
              <Td>
                <StatusBadge status={o.status} label={t(`status.${o.status}`)} />
              </Td>
              <Td>{formatPaise(o.itemsTotalPaise)}</Td>
            </tr>
          ))}
        </Table>
      </div>
    </div>
  );
}
