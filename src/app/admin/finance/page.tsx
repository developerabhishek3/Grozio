import Link from "next/link";
import { PaymentStatus, type LedgerType } from "@prisma/client";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { formatDateTime, startOfIstMonth } from "@/lib/time";
import { ActionForm } from "@/components/action-form";
import { Badge, Input, PageHeader, Stat, Table, Td, cn } from "@/components/ui";
import { adminRecordPayout, adminVerifyVendorBank } from "@/app/actions/admin";

export const metadata = { title: "Finance" };

const TABS = ["overview", "vendors", "cod", "payments", "webhooks"] as const;

export default async function AdminFinance({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string }> }) {
  const sp = await searchParams;
  const tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? sp.tab! : "overview";
  return (
    <div className="space-y-4">
      <PageHeader title="Finance" />
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link key={t} href={`/admin/finance?tab=${t}`} className={cn("rounded-full px-3 py-1 text-sm font-semibold capitalize", tab === t ? "bg-brand-green text-white" : "border bg-white")}>
            {t === "cod" ? "COD reconciliation" : t}
          </Link>
        ))}
      </div>
      {tab === "overview" && <Overview />}
      {tab === "vendors" && <Vendors />}
      {tab === "cod" && <Cod />}
      {tab === "payments" && <Payments status={sp.status} />}
      {tab === "webhooks" && <Webhooks />}
    </div>
  );
}

async function Overview() {
  const month = startOfIstMonth();
  const sum = async (type: LedgerType, since?: Date) =>
    (await db.ledgerEntry.aggregate({ where: { account: "PLATFORM", type, ...(since ? { createdAt: { gte: since } } : {}) }, _sum: { amountPaise: true } }))._sum.amountPaise ?? 0;
  const types: LedgerType[] = ["COMMISSION", "DELIVERY_FEE", "COUPON_DISCOUNT", "RIDER_EARNING", "RIDER_INCENTIVE", "GATEWAY_FEE", "REFUND", "VENDOR_REFUND_ADJUSTMENT"];
  const [monthVals, allVals] = await Promise.all([Promise.all(types.map((t) => sum(t, month))), Promise.all(types.map((t) => sum(t)))]);
  const net = (v: number[]) => v.reduce((s, x) => s + x, 0);
  const recent = await db.ledgerEntry.findMany({ orderBy: { createdAt: "desc" }, take: 40, include: { order: { select: { orderNo: true, id: true } }, shop: { select: { name: true } }, rider: { select: { fullName: true } } } });
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Platform net (month)" value={formatPaise(net(monthVals))} tone={net(monthVals) >= 0 ? "green" : "red"} />
        <Stat label="Platform net (all time)" value={formatPaise(net(allVals))} />
        {types.map((t, i) => (
          <Stat key={t} label={`${t.replaceAll("_", " ").toLowerCase()} (month)`} value={formatPaise(monthVals[i])} hint={`all time ${formatPaise(allVals[i])}`} />
        ))}
      </div>
      <p className="text-xs text-gray-500">Platform account: commission + delivery fees + vendor recoveries − discounts/promo credit − rider pay − gateway fees − refunds. Every entry is immutable (append-only ledger).</p>
      <h2 className="font-bold">Latest ledger entries</h2>
      <Table head={["When", "Account", "Type", "Amount", "Order", "Party", "Memo"]}>
        {recent.map((e) => (
          <tr key={e.id}>
            <Td className="whitespace-nowrap text-xs">{formatDateTime(e.createdAt)}</Td>
            <Td>{e.account}</Td>
            <Td className="text-xs">{e.type}</Td>
            <Td className={e.amountPaise < 0 ? "text-red-600" : "text-brand-green"}>{formatPaise(e.amountPaise)}</Td>
            <Td>
              {e.order && (
                <Link href={`/admin/orders/${e.order.id}`} className="font-mono text-brand-green">
                  {e.order.orderNo}
                </Link>
              )}
            </Td>
            <Td className="text-xs">{e.shop?.name ?? e.rider?.fullName ?? ""}</Td>
            <Td className="text-xs">{e.memo}</Td>
          </tr>
        ))}
      </Table>
    </>
  );
}

async function Vendors() {
  const shops = await db.shop.findMany({ where: { vendorId: { not: null } }, include: { vendor: true }, orderBy: { name: "asc" } });
  const rows = await db.ledgerEntry.groupBy({ by: ["shopId", "type"], where: { account: "VENDOR" }, _sum: { amountPaise: true } });
  const bal = (shopId: string, type?: LedgerType) => rows.filter((r) => r.shopId === shopId && (!type || r.type === type)).reduce((s, r) => s + (r._sum.amountPaise ?? 0), 0);
  return (
    <Table head={["Shop", "Payout account", "Payable", "Refund adj.", "Paid out", "Balance due", "Record payout"]}>
      {shops.map((s) => {
        const due = bal(s.id);
        return (
          <tr key={s.id}>
            <Td>
              <Link href={`/admin/shops/${s.id}`} className="font-semibold text-brand-green">
                {s.name}
              </Link>
            </Td>
            <Td className="text-xs">
              {s.vendor?.bankAccountName} {s.vendor?.bankAccountLast4 && `••••${s.vendor.bankAccountLast4}`} {s.vendor?.bankIfsc} {s.vendor?.upiId}
              <div className="mt-1 flex items-center gap-1">
                {s.vendor?.bankVerified ? <Badge tone="green">Verified</Badge> : <Badge tone="yellow">Unverified</Badge>}
                {s.vendor && (
                  <ActionForm action={adminVerifyVendorBank}>
                    <input type="hidden" name="id" value={s.vendor.id} />
                    <input type="hidden" name="verified" value={s.vendor.bankVerified ? "0" : "1"} />
                    <button className="text-xs text-brand-green underline">{s.vendor.bankVerified ? "unverify" : "mark verified"}</button>
                  </ActionForm>
                )}
              </div>
            </Td>
            <Td>{formatPaise(bal(s.id, "VENDOR_PAYABLE"))}</Td>
            <Td>{formatPaise(bal(s.id, "VENDOR_REFUND_ADJUSTMENT"))}</Td>
            <Td>{formatPaise(-bal(s.id, "PAYOUT"))}</Td>
            <Td className="font-bold">{formatPaise(due)}</Td>
            <Td>
              {due > 0 && (
                <ActionForm action={adminRecordPayout} confirm="Record this vendor payout as paid?" className="flex gap-1">
                  <input type="hidden" name="party" value="VENDOR" />
                  <input type="hidden" name="targetId" value={s.id} />
                  <Input name="amount" type="number" step="0.01" min="1" max={due / 100} defaultValue={due / 100} className="w-24 py-1" />
                  <Input name="reference" required placeholder="UTR" className="w-24 py-1" />
                  <button className="rounded bg-brand-green px-2 text-xs font-semibold text-white">Paid</button>
                </ActionForm>
              )}
            </Td>
          </tr>
        );
      })}
    </Table>
  );
}

async function Cod() {
  const riders = await db.deliveryProfile.findMany({ select: { id: true, fullName: true, isOnline: true } });
  const rows = await db.ledgerEntry.groupBy({ by: ["riderId", "type"], where: { account: "RIDER", type: { in: ["COD_COLLECTED", "COD_DEPOSITED"] } }, _sum: { amountPaise: true } });
  const v = (id: string, t: LedgerType) => rows.find((r) => r.riderId === id && r.type === t)?._sum.amountPaise ?? 0;
  const codOrders = await db.order.aggregate({ where: { paymentMethod: "COD", status: "DELIVERED" }, _sum: { codCollectedPaise: true }, _count: true });
  return (
    <>
      <p className="text-sm">
        Delivered COD orders: <b>{codOrders._count}</b> · cash collected <b>{formatPaise(codOrders._sum.codCollectedPaise ?? 0)}</b>
      </p>
      <Table head={["Rider", "Collected", "Deposited", "Still held", ""]}>
        {riders.map((r) => {
          const collected = -v(r.id, "COD_COLLECTED");
          const deposited = v(r.id, "COD_DEPOSITED");
          if (!collected) return null;
          return (
            <tr key={r.id}>
              <Td>{r.fullName}</Td>
              <Td>{formatPaise(collected)}</Td>
              <Td>{formatPaise(deposited)}</Td>
              <Td className={collected - deposited > 0 ? "font-bold text-yellow-700" : ""}>{formatPaise(collected - deposited)}</Td>
              <Td>
                <Link href={`/admin/delivery/${r.id}`} className="text-brand-green">
                  Record deposit →
                </Link>
              </Td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}

async function Payments({ status }: { status?: string }) {
  const valid = status && status in PaymentStatus ? (status as PaymentStatus) : undefined;
  const payments = await db.payment.findMany({
    where: valid ? { status: valid } : { provider: { not: "cod" } },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { order: { select: { orderNo: true, id: true } } },
  });
  return (
    <>
      <div className="flex gap-2 text-sm">
        {["", "CAPTURED", "FAILED", "PENDING", "CREATED", "REFUNDED", "PARTIALLY_REFUNDED"].map((s) => (
          <Link key={s} href={`/admin/finance?tab=payments${s ? `&status=${s}` : ""}`} className={cn("rounded px-2 py-0.5", (status ?? "") === s ? "bg-gray-900 text-white" : "border")}>
            {s || "Online"}
          </Link>
        ))}
      </div>
      <Table head={["Created", "Order", "Provider", "Amount", "Status", "Gateway ids", "Error"]}>
        {payments.map((p) => (
          <tr key={p.id}>
            <Td className="whitespace-nowrap text-xs">{formatDateTime(p.createdAt)}</Td>
            <Td>
              <Link href={`/admin/orders/${p.order.id}`} className="font-mono text-brand-green">
                {p.order.orderNo}
              </Link>
            </Td>
            <Td>
              {p.provider} {p.method}
            </Td>
            <Td>{formatPaise(p.amountPaise)}</Td>
            <Td>
              <Badge tone={p.status === "CAPTURED" ? "green" : p.status === "FAILED" ? "red" : "gray"}>{p.status}</Badge>
            </Td>
            <Td className="font-mono text-[10px]">
              {p.gatewayOrderId}
              <br />
              {p.gatewayPaymentId}
            </Td>
            <Td className="text-xs text-red-600">{p.errorDescription}</Td>
          </tr>
        ))}
      </Table>
    </>
  );
}

async function Webhooks() {
  const events = await db.webhookEvent.findMany({ orderBy: { receivedAt: "desc" }, take: 100 });
  return (
    <Table head={["Received", "Provider", "Event id", "Type", "Status", "Error"]}>
      {events.map((e) => (
        <tr key={e.id}>
          <Td className="whitespace-nowrap text-xs">{formatDateTime(e.receivedAt)}</Td>
          <Td>{e.provider}</Td>
          <Td className="font-mono text-[10px]">{e.eventId}</Td>
          <Td>{e.type}</Td>
          <Td>
            <Badge tone={e.status === "PROCESSED" ? "green" : e.status === "ERROR" ? "red" : "gray"}>{e.status}</Badge>
          </Td>
          <Td className="text-xs text-red-600">{e.error}</Td>
        </tr>
      ))}
    </Table>
  );
}
