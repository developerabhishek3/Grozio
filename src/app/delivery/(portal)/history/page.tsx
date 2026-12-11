import Link from "next/link";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { getRiderContext } from "@/server/rider";
import { Badge, PageHeader, Table, Td } from "@/components/ui";

export default async function RiderHistory() {
  const { rider } = await getRiderContext("/delivery/history");
  const { t, lang } = await getT();
  const rows = await db.deliveryAssignment.findMany({
    where: { riderId: rider.id, status: { in: ["COMPLETED", "FAILED", "DECLINED", "CANCELLED"] } },
    include: { order: { include: { shop: { select: { name: true, nameHi: true } } } } },
    orderBy: { offeredAt: "desc" },
    take: 100,
  });
  return (
    <div>
      <PageHeader title={t("rider.history")} />
      <Table head={["#", t("common.date"), t("rider.pickup"), t("common.status"), t("rider.earnings")]}>
        {rows.map((a) => (
          <tr key={a.id}>
            <Td>
              <Link href={`/delivery/assignments/${a.orderId}`} className="font-mono font-semibold text-brand-green">
                {a.order.orderNo}
              </Link>
            </Td>
            <Td>{formatDateTime(a.completedAt ?? a.respondedAt ?? a.offeredAt, lang)}</Td>
            <Td>{pick(lang, a.order.shop.name, a.order.shop.nameHi)}</Td>
            <Td>
              <Badge tone={a.status === "COMPLETED" ? "green" : a.status === "FAILED" ? "red" : "gray"}>{a.status}</Badge>
              {a.failReason && <div className="text-xs text-gray-500">{a.failReason}</div>}
            </Td>
            <Td>{a.status === "COMPLETED" ? formatPaise(a.order.riderEarningPaise) : "—"}</Td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
