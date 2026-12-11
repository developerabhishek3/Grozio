import Link from "next/link";
import type { RefundStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { ActionForm } from "@/components/action-form";
import { Badge, Input, PageHeader, Table, Td, cn } from "@/components/ui";
import { adminCompleteManualRefund, adminDecideRefund, adminRetryRefund } from "@/app/actions/admin";

export const metadata = { title: "Refunds" };

const STATUSES: RefundStatus[] = ["REQUESTED", "APPROVED", "PROCESSING", "PROCESSED", "FAILED", "REJECTED"];

export default async function AdminRefunds({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const sp = await searchParams;
  const status = STATUSES.includes(sp.status as RefundStatus) ? (sp.status as RefundStatus) : undefined;
  const refunds = await db.refund.findMany({
    where: status ? { status } : { status: { in: ["REQUESTED", "PROCESSING", "FAILED", "APPROVED"] } },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { order: { select: { id: true, orderNo: true, paymentMethod: true, totalPaise: true, customer: { select: { phone: true } } } } },
  });
  return (
    <div>
      <PageHeader title="Refunds" subtitle="Online refunds go back through the gateway; COD refunds are paid manually (UPI/cash) and recorded here." />
      <div className="mb-3 flex flex-wrap gap-2">
        {["", ...STATUSES].map((s) => (
          <Link key={s} href={s ? `/admin/refunds?status=${s}` : "/admin/refunds"} className={cn("rounded-full px-3 py-1 text-sm font-semibold", (sp.status ?? "") === s ? "bg-brand-green text-white" : "border bg-white")}>
            {s || "Needs action"}
          </Link>
        ))}
      </div>
      <Table head={["Created", "Order", "Amount", "Status", "Reason / notes", "Action"]}>
        {refunds.map((r) => (
          <tr key={r.id}>
            <Td className="whitespace-nowrap text-xs">{formatDateTime(r.createdAt)}</Td>
            <Td>
              <Link href={`/admin/orders/${r.order.id}`} className="font-mono text-brand-green">
                {r.order.orderNo}
              </Link>
              <div className="text-xs text-gray-500">
                {r.order.paymentMethod} · {r.order.customer.phone}
              </div>
            </Td>
            <Td>
              {formatPaise(r.amountPaise)}
              <div className="text-xs text-gray-500">of {formatPaise(r.order.totalPaise)}</div>
            </Td>
            <Td>
              <Badge tone={r.status === "PROCESSED" ? "green" : r.status === "FAILED" || r.status === "REJECTED" ? "red" : "yellow"}>{r.status}</Badge>
              {r.chargeVendor && <div className="text-xs">vendor charged</div>}
            </Td>
            <Td className="max-w-xs text-xs">
              {r.reason}
              {r.notes && <div className="text-gray-500">{r.notes}</div>}
            </Td>
            <Td>
              {r.status === "REQUESTED" && (
                <div className="space-y-1">
                  <ActionForm action={adminDecideRefund} submitLabel="Approve" className="flex flex-wrap items-center gap-1">
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="decision" value="approve" />
                    <Input name="amount" type="number" step="0.01" defaultValue={r.amountPaise / 100} className="w-24 py-1" />
                    <label className="text-xs">
                      <input type="checkbox" name="chargeVendor" /> vendor
                    </label>
                  </ActionForm>
                  <ActionForm action={adminDecideRefund} submitLabel="Reject" submitVariant="danger" className="flex gap-1">
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="decision" value="reject" />
                    <Input name="notes" placeholder="Reason" className="w-32 py-1" />
                  </ActionForm>
                </div>
              )}
              {r.status === "PROCESSING" && !r.gatewayRefundId && (
                <ActionForm action={adminCompleteManualRefund} submitLabel="Mark paid" className="flex gap-1">
                  <input type="hidden" name="id" value={r.id} />
                  <Input name="reference" required placeholder="UPI ref" className="w-28 py-1" />
                </ActionForm>
              )}
              {r.status === "PROCESSING" && r.gatewayRefundId && <span className="text-xs text-gray-500">Awaiting gateway confirmation</span>}
              {r.status === "FAILED" && (
                <ActionForm action={adminRetryRefund} submitLabel="Retry">
                  <input type="hidden" name="id" value={r.id} />
                </ActionForm>
              )}
            </Td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
