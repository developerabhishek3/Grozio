import Link from "next/link";
import type { TicketStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/time";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, PageHeader, Select, Table, Td, Textarea, cn } from "@/components/ui";
import { adminReplyTicket } from "@/app/actions/admin";

export const metadata = { title: "Support" };

const STATUSES: TicketStatus[] = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];

export default async function AdminSupport({ searchParams }: { searchParams: Promise<{ ticket?: string; status?: string }> }) {
  const sp = await searchParams;
  if (sp.ticket) {
    const t = await db.supportTicket.findUnique({
      where: { id: sp.ticket },
      include: { user: { select: { id: true, name: true, phone: true, role: true } }, order: { select: { id: true, orderNo: true } }, messages: { orderBy: { createdAt: "asc" } } },
    });
    if (t)
      return (
        <div className="max-w-3xl space-y-3">
          <PageHeader
            title={t.subject}
            subtitle={
              <>
                <Link href={`/admin/customers/${t.user.id}`} className="text-brand-green">
                  {t.user.name ?? t.user.phone}
                </Link>{" "}
                ({t.user.role}) · against {t.against} · {t.status}{" "}
                {t.order && (
                  <Link href={`/admin/orders/${t.order.id}`} className="text-brand-green">
                    · #{t.order.orderNo}
                  </Link>
                )}
              </>
            }
          />
          <Card className="space-y-2 p-4">
            {t.messages.map((m) => (
              <div key={m.id} className={cn("max-w-[85%] rounded-xl px-3 py-2 text-sm", m.fromStaff ? "ml-auto bg-green-50" : "bg-gray-100")}>
                <div className="whitespace-pre-line">{m.body}</div>
                <div className="mt-1 text-[10px] text-gray-500">
                  {m.fromStaff ? "Support" : "User"} · {formatDateTime(m.createdAt)}
                </div>
              </div>
            ))}
          </Card>
          <ActionForm action={adminReplyTicket} resetOnSuccess submitLabel="Send / update" className="space-y-2">
            <input type="hidden" name="ticketId" value={t.id} />
            <Textarea name="body" placeholder="Reply to the user (optional)" maxLength={2000} />
            <Select name="status" defaultValue={t.status === "OPEN" ? "IN_PROGRESS" : t.status} className="w-48">
              {STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </ActionForm>
          <Link href="/admin/support" className="text-sm text-brand-green">
            ← All tickets
          </Link>
        </div>
      );
  }
  const status = STATUSES.includes(sp.status as TicketStatus) ? (sp.status as TicketStatus) : undefined;
  const tickets = await db.supportTicket.findMany({
    where: status ? { status } : { status: { in: ["OPEN", "IN_PROGRESS"] } },
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: { user: { select: { name: true, phone: true } }, order: { select: { orderNo: true } }, _count: { select: { messages: true } } },
  });
  return (
    <div>
      <PageHeader title="Support tickets" />
      <div className="mb-3 flex gap-2">
        {["", ...STATUSES].map((s) => (
          <Link key={s} href={s ? `/admin/support?status=${s}` : "/admin/support"} className={cn("rounded-full px-3 py-1 text-sm font-semibold", (sp.status ?? "") === s ? "bg-brand-green text-white" : "border bg-white")}>
            {s || "Open"}
          </Link>
        ))}
      </div>
      <Table head={["Updated", "Subject", "User", "Against", "Order", "Msgs", "Status"]}>
        {tickets.map((t) => (
          <tr key={t.id}>
            <Td className="whitespace-nowrap text-xs">{formatDateTime(t.updatedAt)}</Td>
            <Td>
              <Link href={`/admin/support?ticket=${t.id}`} className="font-semibold text-brand-green">
                {t.subject}
              </Link>
            </Td>
            <Td>{t.user.name ?? t.user.phone}</Td>
            <Td>{t.against}</Td>
            <Td>{t.order?.orderNo ?? ""}</Td>
            <Td>{t._count.messages}</Td>
            <Td>
              <Badge tone={t.status === "OPEN" ? "red" : t.status === "IN_PROGRESS" ? "yellow" : "green"}>{t.status}</Badge>
            </Td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
