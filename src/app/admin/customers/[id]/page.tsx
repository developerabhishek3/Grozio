import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { ActionForm } from "@/components/action-form";
import { StatusBadge } from "@/components/status-badge";
import { Badge, Card, Field, Input, PageHeader, Table, Td } from "@/components/ui";
import { adminAdjustPromoCredit, adminSetUserStatus } from "@/app/actions/admin";

export const metadata = { title: "User" };

export default async function AdminCustomer({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await db.user.findUnique({
    where: { id },
    include: {
      addresses: { where: { deletedAt: null } },
      orders: { orderBy: { createdAt: "desc" }, take: 50, include: { shop: { select: { name: true } } } },
      tickets: { orderBy: { createdAt: "desc" }, take: 10 },
      vendorProfile: { include: { shops: { select: { id: true, name: true } } } },
      deliveryProfile: { select: { id: true } },
      referredBy: { select: { id: true, phone: true } },
      _count: { select: { referrals: true } },
    },
  });
  if (!u) notFound();
  return (
    <div className="max-w-5xl space-y-4">
      <PageHeader
        title={u.name ?? u.phone}
        subtitle={
          <>
            {u.phone} · {u.role} · <Badge tone={u.status === "ACTIVE" ? "green" : "red"}>{u.status}</Badge> {u.blockedReason && `— ${u.blockedReason}`} · joined {formatDateTime(u.createdAt)} · last login {formatDateTime(u.lastLoginAt)}
          </>
        }
      />
      <div className="flex flex-wrap gap-3 text-sm">
        {u.vendorProfile?.shops.map((s) => (
          <Link key={s.id} href={`/admin/shops/${s.id}`} className="text-brand-green">
            🏪 {s.name}
          </Link>
        ))}
        {u.deliveryProfile && (
          <Link href={`/admin/delivery/${u.deliveryProfile.id}`} className="text-brand-green">
            🛵 Rider profile
          </Link>
        )}
        <span>
          Referral code {u.referralCode ?? "—"} · {u._count.referrals} referred {u.referredBy && `· referred by ${u.referredBy.phone}`}
        </span>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-2 font-bold">Account status</h2>
          <ActionForm action={adminSetUserStatus} submitLabel={u.status === "ACTIVE" ? "Block user" : "Unblock user"} submitVariant={u.status === "ACTIVE" ? "danger" : "primary"} confirm="Are you sure?" className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={u.id} />
            <input type="hidden" name="status" value={u.status === "ACTIVE" ? "BLOCKED" : "ACTIVE"} />
            {u.status === "ACTIVE" && (
              <Field label="Reason">
                <Input name="reason" required className="w-56" />
              </Field>
            )}
          </ActionForm>
        </Card>
        <Card className="p-4">
          <h2 className="mb-2 font-bold">Promo credit: {formatPaise(u.promoCreditPaise)}</h2>
          <ActionForm action={adminAdjustPromoCredit} submitLabel="Adjust" className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={u.id} />
            <Field label="± ₹">
              <Input name="delta" type="number" step="1" required className="w-24" />
            </Field>
            <Field label="Memo">
              <Input name="memo" required minLength={3} className="w-48" />
            </Field>
          </ActionForm>
        </Card>
      </div>
      <Card className="p-4 text-sm">
        <h2 className="mb-2 font-bold">Addresses</h2>
        <ul className="space-y-1">
          {u.addresses.map((a) => (
            <li key={a.id}>
              {a.label}: {[a.house, a.locality, a.landmark, a.city].filter(Boolean).join(", ")} · {a.contactPhone}
            </li>
          ))}
        </ul>
      </Card>
      <div>
        <h2 className="mb-2 font-bold">Orders</h2>
        <Table head={["#", "Date", "Shop", "Status", "Total"]}>
          {u.orders.map((o) => (
            <tr key={o.id}>
              <Td>
                <Link href={`/admin/orders/${o.id}`} className="font-mono text-brand-green">
                  {o.orderNo}
                </Link>
              </Td>
              <Td>{formatDateTime(o.createdAt)}</Td>
              <Td>{o.shop.name}</Td>
              <Td>
                <StatusBadge status={o.status} label={o.status.replaceAll("_", " ")} />
              </Td>
              <Td>{formatPaise(o.totalPaise)}</Td>
            </tr>
          ))}
        </Table>
      </div>
      {u.tickets.length > 0 && (
        <Card className="p-4 text-sm">
          <h2 className="mb-2 font-bold">Support tickets</h2>
          {u.tickets.map((t) => (
            <Link key={t.id} href={`/admin/support?ticket=${t.id}`} className="block text-brand-green">
              {t.subject} · {t.status}
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}
