import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { formatDate, formatDateTime, startOfIstMonth } from "@/lib/time";
import { riderBalance } from "@/server/services/ledger";
import { getRiderContext } from "@/server/rider";
import { Badge, PageHeader, Stat, Table, Td } from "@/components/ui";

const LABEL: Record<string, [string, string]> = {
  RIDER_EARNING: ["Delivery earning", "डिलीवरी कमाई"],
  RIDER_INCENTIVE: ["Incentive", "प्रोत्साहन"],
  COD_COLLECTED: ["Cash collected (COD)", "नकद लिया (COD)"],
  COD_DEPOSITED: ["Cash deposited", "नकद जमा"],
  PAYOUT: ["Payout", "भुगतान"],
  ADJUSTMENT: ["Adjustment", "समायोजन"],
};

export default async function RiderEarnings() {
  const { rider } = await getRiderContext("/delivery/earnings");
  const { t, lang } = await getT();
  const month = startOfIstMonth();
  const [bal, monthEarn, entries, payouts] = await Promise.all([
    riderBalance(rider.id),
    db.ledgerEntry.aggregate({ where: { account: "RIDER", riderId: rider.id, type: { in: ["RIDER_EARNING", "RIDER_INCENTIVE"] }, createdAt: { gte: month } }, _sum: { amountPaise: true }, _count: true }),
    db.ledgerEntry.findMany({ where: { account: "RIDER", riderId: rider.id }, orderBy: { createdAt: "desc" }, take: 100, include: { order: { select: { orderNo: true } } } }),
    db.payout.findMany({ where: { party: "RIDER", riderId: rider.id }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  return (
    <div className="space-y-4">
      <PageHeader title={t("rider.earnings")} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={pick(lang, "This month", "इस माह")} value={formatPaise(monthEarn._sum.amountPaise ?? 0)} tone="green" />
        <Stat label={pick(lang, "Total earned", "कुल कमाई")} value={formatPaise(bal.earnings)} />
        <Stat label={t("vendor.paidOut")} value={formatPaise(bal.paidOut)} />
        <Stat label={t("rider.codToDeposit")} value={formatPaise(bal.codHeld)} tone={bal.codHeld > 0 ? "yellow" : undefined} hint={pick(lang, "Deposit cash with DwaarTak", "नकद द्वार तक में जमा करें")} />
      </div>
      <p className="text-sm text-gray-600">
        {pick(lang, "Net payable to you", "आपको देय शुद्ध राशि")}: <b>{formatPaise(bal.balance)}</b> {pick(lang, "(earnings − payouts − cash you still hold)", "(कमाई − भुगतान − आपके पास नकद)")}
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <Table head={[t("common.date"), pick(lang, "Type", "प्रकार"), "#", t("common.amount")]}>
          {entries.map((e) => (
            <tr key={e.id}>
              <Td className="whitespace-nowrap">{formatDateTime(e.createdAt, lang)}</Td>
              <Td>{pick(lang, ...(LABEL[e.type] ?? [e.type, e.type]))}</Td>
              <Td>{e.order?.orderNo ?? e.memo ?? ""}</Td>
              <Td className={e.amountPaise < 0 ? "text-red-600" : "text-brand-green"}>{formatPaise(e.amountPaise)}</Td>
            </tr>
          ))}
        </Table>
        <Table head={[t("common.date"), t("common.amount"), t("common.status"), "Ref"]}>
          {payouts.map((p) => (
            <tr key={p.id}>
              <Td>{formatDate(p.paidAt ?? p.createdAt, lang)}</Td>
              <Td>{formatPaise(p.amountPaise)}</Td>
              <Td>
                <Badge tone={p.status === "PAID" ? "green" : "yellow"}>{p.status}</Badge>
              </Td>
              <Td className="font-mono text-xs">{p.reference ?? ""}</Td>
            </tr>
          ))}
        </Table>
      </div>
    </div>
  );
}
