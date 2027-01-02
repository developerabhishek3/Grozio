import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { StatusBadge } from "@/components/status-badge";
import { RiderOrdersPage } from "./rider-orders";

export async function generateMetadata() {
  const { t } = await getT();
  const user = await getCurrentUser();
  return { title: user?.role === "DELIVERY" ? t("rider.ordersTitle") : t("orders.title") };
}

export default async function OrdersPage() {
  const user = await requireUser("/orders");
  if (user.role === "DELIVERY") return <RiderOrdersPage />;
  const { t, lang } = await getT();
  const orders = await db.order.findMany({
    where: { customerId: user.id },
    orderBy: { createdAt: "desc" },
    include: { shop: { select: { name: true, nameHi: true } }, _count: { select: { items: true } } },
    take: 100,
  });
  return (
    <div>
      <PageHeader title={t("orders.title")} />
      {orders.length === 0 ? (
        <EmptyState icon="📦" title={t("orders.empty")}>
          <LinkButton href="/">{t("cart.startShopping")}</LinkButton>
        </EmptyState>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => (
            <Link key={o.id} href={`/orders/${o.id}`} className="block rounded-xl border border-gray-200 bg-white p-4 hover:border-brand-green">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold">{pick(lang, o.shop.name, o.shop.nameHi)}</div>
                  <div className="text-xs text-gray-500">
                    #{o.orderNo} · {formatDateTime(o.createdAt, lang)} · {o._count.items} {t("common.items")}
                  </div>
                </div>
                <StatusBadge status={o.status} label={t(`status.${o.status}`)} />
              </div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="font-semibold">{formatPaise(o.totalPaise)}</span>
                <span className="font-semibold text-brand-green">{t("orders.track")} →</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
