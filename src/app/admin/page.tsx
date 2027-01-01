import Link from "next/link";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { formatDateTime, startOfIstDay, startOfIstMonth } from "@/lib/time";
import { onlinePaymentsConfigured } from "@/lib/env";
import { ACTIVE_STATUSES } from "@/server/order-state";
import { getSettings } from "@/server/settings";
import { smsOtpConfigured } from "@/server/messaging";
import { ActionForm } from "@/components/action-form";
import { StatusBadge } from "@/components/status-badge";
import { Alert, Card, PageHeader, Stat, Table, Td } from "@/components/ui";
import { adminPing } from "@/app/actions/admin";
import { getAdminLaunchOffer } from "@/server/launch-offer";

export const metadata = { title: "Dashboard" };

const COUNTED = ["PLACED", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "RIDER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLATION_REQUESTED"] as const;

export default async function AdminDashboard() {
  const today = startOfIstDay();
  const month = startOfIstMonth();
  const settings = await getSettings();
  const [todayAgg, monthAgg, deliveredToday, cancelledToday, activeOrders, activeShops, leadShops, ridersOnline, ridersPending, failedPayments, pendingRefunds, codHeld, daily, liveOrders, customers, launch] = await Promise.all([
    db.order.aggregate({ where: { placedAt: { gte: today }, status: { in: [...COUNTED] } }, _sum: { totalPaise: true, itemsTotalPaise: true }, _count: true }),
    db.order.aggregate({ where: { deliveredAt: { gte: month }, status: "DELIVERED" }, _sum: { itemsTotalPaise: true, commissionPaise: true, deliveryFeePaise: true, discountPaise: true }, _count: true }),
    db.order.count({ where: { deliveredAt: { gte: today }, status: "DELIVERED" } }),
    db.order.count({ where: { cancelledAt: { gte: today } } }),
    db.order.count({ where: { status: { in: ACTIVE_STATUSES } } }),
    db.shop.count({ where: { status: "ACTIVE" } }),
    db.shop.count({ where: { status: { in: ["LEAD", "PENDING"] } } }),
    db.deliveryProfile.count({ where: { isOnline: true } }),
    db.deliveryProfile.count({ where: { verificationStatus: "PENDING" } }),
    db.payment.count({ where: { status: "FAILED", createdAt: { gte: today } } }),
    db.refund.count({ where: { status: { in: ["REQUESTED", "PROCESSING", "FAILED"] } } }),
    db.ledgerEntry.aggregate({ where: { account: "RIDER", type: { in: ["COD_COLLECTED", "COD_DEPOSITED"] } }, _sum: { amountPaise: true } }),
    db.$queryRaw<{ d: string; n: bigint; gmv: bigint | null }[]>`
      SELECT to_char(("placedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS d,
             count(*) AS n, sum("itemsTotalPaise") AS gmv
      FROM orders
      WHERE "placedAt" >= now() - interval '14 days' AND status NOT IN ('PENDING_PAYMENT','PAYMENT_FAILED')
      GROUP BY 1 ORDER BY 1`,
    db.order.findMany({
      where: { status: { in: ACTIVE_STATUSES } },
      orderBy: { placedAt: "asc" },
      take: 15,
      include: { shop: { select: { name: true } }, rider: { select: { fullName: true } } },
    }),
    db.user.count({ where: { role: "CUSTOMER" } }),
    getAdminLaunchOffer(),
  ]);
  const maxN = Math.max(1, ...daily.map((r) => Number(r.n)));
  const now = new Date();

  return (
    <div className="space-y-4">
      <PageHeader
        title="Dashboard"
        subtitle={formatDateTime(now)}
        actions={
          <ActionForm action={adminPing} submitLabel="Test realtime" submitVariant="secondary" />
        }
      />
      {!onlinePaymentsConfigured() && <Alert tone="yellow">Customer checkout is cash on delivery only.</Alert>}
      {!smsOtpConfigured() && <Alert tone="yellow">SMS login is unavailable. Configure SMS_PROVIDER=firebase, FIREBASE_API_KEY, and FIREBASE_PROJECT_ID on the server.</Alert>}
      {!settings.brand.supportPhone && <Alert tone="yellow">Support phone not set — Settings → Brand & support.</Alert>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Orders today" value={todayAgg._count} hint={`GMV ${formatPaise(todayAgg._sum.itemsTotalPaise ?? 0)}`} />
        <Stat label="Delivered today" value={deliveredToday} tone="green" hint={`${cancelledToday} cancelled`} />
        <Stat label="Active orders" value={activeOrders} tone={activeOrders ? "yellow" : undefined} />
        <Stat label="Riders online" value={ridersOnline} hint={`${ridersPending} awaiting verification`} />
        <Stat label="GMV this month" value={formatPaise(monthAgg._sum.itemsTotalPaise ?? 0)} hint={`${monthAgg._count} delivered`} />
        <Stat label="Commission (month)" value={formatPaise(monthAgg._sum.commissionPaise ?? 0)} tone="green" />
        <Stat label="Delivery fees (month)" value={formatPaise(monthAgg._sum.deliveryFeePaise ?? 0)} hint={`Discounts ${formatPaise(monthAgg._sum.discountPaise ?? 0)}`} />
        <Stat label="COD cash with riders" value={formatPaise(-(codHeld._sum.amountPaise ?? 0))} tone={(codHeld._sum.amountPaise ?? 0) < 0 ? "yellow" : undefined} />
        <Stat label="Active shops" value={activeShops} hint={`${leadShops} leads/pending`} />
        <Stat label="Customers" value={customers} />
        <Stat label="Failed payments today" value={failedPayments} tone={failedPayments ? "red" : undefined} />
        <Stat label="Refunds needing action" value={pendingRefunds} tone={pendingRefunds ? "red" : undefined} />
        {launch && <Stat label="FIRST100 redeemed" value={launch.redeemed} hint={`${launch.remaining ?? 0} remaining · ${formatPaise(launch.expenditurePaise)} spent`} />}
        {launch && <Stat label="FIRST100 campaign" value={launch.campaignExpired ? "Expired" : launch.coupon.active ? "Live" : "Disabled"} />}
      </div>

      <Card className="p-4">
        <h2 className="mb-3 font-bold">Orders — last 14 days</h2>
        {daily.length === 0 ? (
          <p className="text-sm text-gray-500">No orders yet.</p>
        ) : (
          <div className="flex h-40 items-end gap-1">
            {daily.map((r) => (
              <div key={r.d} className="flex flex-1 flex-col items-center gap-1" title={`${r.d}: ${r.n} orders, ${formatPaise(Number(r.gmv ?? 0))}`}>
                <span className="text-[10px] font-semibold">{Number(r.n)}</span>
                <div className="w-full rounded-t bg-brand-green" style={{ height: `${(Number(r.n) / maxN) * 100}%`, minHeight: 2 }} />
                <span className="text-[10px] text-gray-500">{r.d.slice(8)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div>
        <h2 className="mb-2 font-bold">Live orders</h2>
        <Table head={["#", "Shop", "Placed", "Status", "Rider", "Total"]}>
          {liveOrders.map((o) => {
            const overdue = o.status === "PLACED" && o.acceptDeadline && o.acceptDeadline < now;
            return (
              <tr key={o.id} className={overdue ? "bg-red-50" : ""}>
                <Td>
                  <Link href={`/admin/orders/${o.id}`} className="font-mono font-semibold text-brand-green">
                    {o.orderNo}
                  </Link>
                </Td>
                <Td>{o.shop.name}</Td>
                <Td>{formatDateTime(o.placedAt)}</Td>
                <Td>
                  <StatusBadge status={o.status} label={o.status.replaceAll("_", " ")} />
                  {overdue && <div className="text-xs font-bold text-red-600">Acceptance overdue</div>}
                </Td>
                <Td>{o.rider?.fullName ?? "—"}</Td>
                <Td>{formatPaise(o.totalPaise)}</Td>
              </tr>
            );
          })}
        </Table>
      </div>
    </div>
  );
}
