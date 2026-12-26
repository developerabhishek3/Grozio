import Link from "next/link";
import type { Prisma, Role } from "@prisma/client";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { Badge, Input, PageHeader, Select, Table, Td } from "@/components/ui";

export const metadata = { title: "Customers" };

export default async function AdminCustomers({ searchParams }: { searchParams: Promise<{ q?: string; role?: string }> }) {
  const sp = await searchParams;
  const where: Prisma.UserWhereInput = { role: (["CUSTOMER", "VENDOR", "DELIVERY", "SUBADMIN", "ADMIN"].includes(sp.role ?? "") ? sp.role : "CUSTOMER") as Role };
  if (sp.q) where.OR = [{ phone: { contains: sp.q.replace(/\D/g, "") || sp.q } }, { name: { contains: sp.q, mode: "insensitive" } }];
  const users = await db.user.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { _count: { select: { orders: true } } },
  });
  const spend = await db.order.groupBy({ by: ["customerId"], where: { customerId: { in: users.map((u) => u.id) }, status: "DELIVERED" }, _sum: { totalPaise: true } });
  const spendBy = new Map(spend.map((s) => [s.customerId, s._sum.totalPaise ?? 0]));
  return (
    <div>
      <PageHeader title="Users" subtitle="Customers, vendors, riders and admins" />
      <form className="mb-3 flex gap-2">
        <Input name="q" defaultValue={sp.q} placeholder="Phone or name" className="max-w-xs" />
        <Select name="role" defaultValue={sp.role ?? "CUSTOMER"} className="w-40">
          {["CUSTOMER", "VENDOR", "DELIVERY", "SUBADMIN", "ADMIN"].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </Select>
        <button className="rounded-lg bg-brand-green px-4 text-sm font-semibold text-white">Search</button>
      </form>
      <Table head={["Name", "Phone", "Joined", "Orders", "Delivered spend", "Promo credit", "Status"]}>
        {users.map((u) => (
          <tr key={u.id}>
            <Td>
              <Link href={`/admin/customers/${u.id}`} className="font-semibold text-brand-green">
                {u.name ?? "—"}
              </Link>
            </Td>
            <Td>{u.phone}</Td>
            <Td>{formatDate(u.createdAt)}</Td>
            <Td>{u._count.orders}</Td>
            <Td>{formatPaise(spendBy.get(u.id) ?? 0)}</Td>
            <Td>{formatPaise(u.promoCreditPaise)}</Td>
            <Td>
              <Badge tone={u.status === "ACTIVE" ? "green" : "red"}>{u.status}</Badge>
            </Td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
