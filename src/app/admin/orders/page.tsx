import Link from "next/link";
import type { OrderStatus, Prisma } from "@prisma/client";
import { OrderStatus as OS } from "@prisma/client";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { StatusBadge } from "@/components/status-badge";
import { Input, PageHeader, Select, Table, Td } from "@/components/ui";

export const metadata = { title: "Orders" };

const PAGE = 50;

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ status?: string; shop?: string; q?: string; from?: string; to?: string; method?: string; page?: string }> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.OrderWhereInput = {};
  if (sp.status === "active") where.status = { in: ["PLACED", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "RIDER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY", "CANCELLATION_REQUESTED"] };
  else if (sp.status && sp.status in OS) where.status = sp.status as OrderStatus;
  if (sp.shop) where.shopId = sp.shop;
  if (sp.method === "COD" || sp.method === "ONLINE") where.paymentMethod = sp.method;
  if (sp.q) where.OR = [{ orderNo: { contains: sp.q } }, { customer: { phone: { contains: sp.q.replace(/\D/g, "") || sp.q } } }, { customer: { name: { contains: sp.q, mode: "insensitive" } } }];
  if (sp.from || sp.to) where.createdAt = { ...(sp.from ? { gte: new Date(`${sp.from}T00:00:00+05:30`) } : {}), ...(sp.to ? { lte: new Date(`${sp.to}T23:59:59+05:30`) } : {}) };
  const [orders, count, shops] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE,
      include: { shop: { select: { name: true } }, customer: { select: { name: true, phone: true } }, rider: { select: { fullName: true } } },
    }),
    db.order.count({ where }),
    db.shop.findMany({ where: { status: { not: "LEAD" } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const qs = (p: number) => {
    const u = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
    u.set("page", String(p));
    return `?${u}`;
  };
  const now = new Date();
  return (
    <div>
      <PageHeader title="Orders" subtitle={`${count} matching`} />
      <form className="mb-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-7">
        <Input name="q" defaultValue={sp.q} placeholder="Order no / phone / name" className="lg:col-span-2" />
        <Select name="status" defaultValue={sp.status ?? ""}>
          <option value="">All statuses</option>
          <option value="active">Active (in progress)</option>
          {Object.keys(OS).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
        <Select name="shop" defaultValue={sp.shop ?? ""}>
          <option value="">All shops</option>
          {shops.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <Select name="method" defaultValue={sp.method ?? ""}>
          <option value="">COD + Online</option>
          <option>COD</option>
          <option>ONLINE</option>
        </Select>
        <Input type="date" name="from" defaultValue={sp.from} />
        <div className="flex gap-2">
          <Input type="date" name="to" defaultValue={sp.to} />
          <button className="rounded-lg bg-brand-green px-3 text-sm font-semibold text-white">Go</button>
        </div>
      </form>
      <Table head={["#", "Created", "Customer", "Shop", "Status", "Payment", "Rider", "Total"]}>
        {orders.map((o) => (
          <tr key={o.id} className={o.status === "PLACED" && o.acceptDeadline && o.acceptDeadline < now ? "bg-red-50" : ""}>
            <Td>
              <Link href={`/admin/orders/${o.id}`} className="font-mono font-semibold text-brand-green">
                {o.orderNo}
              </Link>
            </Td>
            <Td className="whitespace-nowrap">{formatDateTime(o.createdAt)}</Td>
            <Td>
              {o.customer.name ?? "—"}
              <div className="text-xs text-gray-500">{o.customer.phone}</div>
            </Td>
            <Td>{o.shop.name}</Td>
            <Td>
              <StatusBadge status={o.status} label={o.status.replaceAll("_", " ")} />
            </Td>
            <Td className="text-xs">
              {o.paymentMethod} · {o.paymentStatus}
            </Td>
            <Td>{o.rider?.fullName ?? "—"}</Td>
            <Td>{formatPaise(o.totalPaise)}</Td>
          </tr>
        ))}
      </Table>
      <div className="mt-3 flex justify-between text-sm">
        {page > 1 ? <Link href={qs(page - 1)}>← Previous</Link> : <span />}
        {page * PAGE < count && <Link href={qs(page + 1)}>Next →</Link>}
      </div>
    </div>
  );
}
