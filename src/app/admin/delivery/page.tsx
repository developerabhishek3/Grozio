import Link from "next/link";
import type { Prisma, VerificationStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/time";
import { Badge, PageHeader, Table, Td, cn } from "@/components/ui";

export const metadata = { title: "Delivery partners" };

export default async function AdminRiders({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const sp = await searchParams;
  const where: Prisma.DeliveryProfileWhereInput = {};
  if (["PENDING", "VERIFIED", "REJECTED"].includes(sp.v ?? "")) where.verificationStatus = sp.v as VerificationStatus;
  const riders = await db.deliveryProfile.findMany({
    where,
    include: { user: { select: { phone: true, status: true } }, _count: { select: { assignments: { where: { status: "COMPLETED" } } } } },
    orderBy: [{ isOnline: "desc" }, { createdAt: "desc" }],
  });
  const codRows = await db.ledgerEntry.groupBy({ by: ["riderId"], where: { account: "RIDER", type: { in: ["COD_COLLECTED", "COD_DEPOSITED"] } }, _sum: { amountPaise: true } });
  const cod = new Map(codRows.map((r) => [r.riderId, -(r._sum.amountPaise ?? 0)]));
  return (
    <div>
      <PageHeader title="Delivery partners" subtitle={`${riders.filter((r) => r.isOnline).length} online now`} />
      <div className="mb-3 flex gap-2">
        {["", "PENDING", "VERIFIED", "REJECTED"].map((s) => (
          <Link key={s} href={s ? `/admin/delivery?v=${s}` : "/admin/delivery"} className={cn("rounded-full px-3 py-1 text-sm font-semibold", (sp.v ?? "") === s ? "bg-brand-green text-white" : "border bg-white")}>
            {s || "All"}
          </Link>
        ))}
      </div>
      <Table head={["Rider", "Phone", "Vehicle", "Verification", "Online", "Last seen", "Deliveries", "Rating", "COD held"]}>
        {riders.map((r) => (
          <tr key={r.id}>
            <Td>
              <Link href={`/admin/delivery/${r.id}`} className="font-semibold text-brand-green">
                {r.fullName}
              </Link>
              {!r.active && <Badge tone="red" className="ml-1">Inactive</Badge>}
            </Td>
            <Td>{r.user.phone}</Td>
            <Td>
              {r.vehicleType} {r.vehicleNumber}
            </Td>
            <Td>
              <Badge tone={r.verificationStatus === "VERIFIED" ? "green" : r.verificationStatus === "PENDING" ? "yellow" : "red"}>{r.verificationStatus}</Badge>
            </Td>
            <Td>{r.isOnline ? "🟢" : "⚪"}</Td>
            <Td className="text-xs">{formatDateTime(r.lastSeenAt)}</Td>
            <Td>{r._count.assignments}</Td>
            <Td>{r.ratingCount ? `★ ${r.ratingAvg.toFixed(1)}` : "—"}</Td>
            <Td className={(cod.get(r.id) ?? 0) > 0 ? "font-bold text-yellow-700" : ""}>₹{((cod.get(r.id) ?? 0) / 100).toFixed(0)}</Td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
