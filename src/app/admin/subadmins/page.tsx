import Link from "next/link";
import { db } from "@/lib/db";
import { displayPhone } from "@/lib/phone";
import { formatDateTime } from "@/lib/time";
import { requireAdmin } from "@/server/admin";
import { addSubadmin, removeSubadmin } from "@/app/actions/subadmin";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, Field, Input, PageHeader } from "@/components/ui";

export const metadata = { title: "Subadmins" };

export default async function AdminSubadmins() {
  await requireAdmin("/admin/subadmins");
  const users = await db.user.findMany({
    where: { role: "SUBADMIN" },
    select: { id: true, name: true, phone: true, status: true, lastLoginAt: true },
    orderBy: { createdAt: "asc" },
  });
  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader
        title="Subadmins"
        subtitle="Subadmins receive customer orders, contact vendors, and update order statuses."
        actions={<Link href="/subadmin" className="text-sm font-semibold text-brand-green">Open order processing →</Link>}
      />
      <Card className="p-4">
        <h2 className="mb-3 font-bold">Add a subadmin</h2>
        <ActionForm action={addSubadmin} submitLabel="Add subadmin" resetOnSuccess className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" required><Input name="name" required minLength={2} maxLength={80} /></Field>
            <Field label="Mobile number" required><Input name="phone" type="tel" required placeholder="10-digit mobile number" /></Field>
          </div>
          <p className="text-sm text-gray-600">The subadmin logs in with an OTP sent to this mobile number.</p>
        </ActionForm>
      </Card>
      {users.length === 0 ? (
        <EmptyState icon="🧑‍💼" title="No subadmins yet">
          <p className="text-sm text-gray-600">Add a subadmin to process orders. Until then, new orders remain available to the Super Admin.</p>
        </EmptyState>
      ) : (
        <div className="space-y-2">
          {users.map((u) => (
            <Card key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="text-sm">
                <div className="flex items-center gap-2 font-bold">{u.name ?? "—"} <Badge tone={u.status === "ACTIVE" ? "green" : "red"}>{u.status}</Badge></div>
                <div>{displayPhone(u.phone)}</div>
                <div className="text-xs text-gray-500">Last login: {formatDateTime(u.lastLoginAt)}</div>
              </div>
              <ActionForm action={removeSubadmin} submitLabel="Remove access" submitVariant="danger" confirm="Remove this subadmin's access?">
                <input type="hidden" name="userId" value={u.id} />
              </ActionForm>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
