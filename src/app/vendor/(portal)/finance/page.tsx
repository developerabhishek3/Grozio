import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { formatDate, formatDateTime, startOfIstMonth } from "@/lib/time";
import { vendorBalance } from "@/server/services/ledger";
import { getVendorContext } from "@/server/vendor";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Field, Input, PageHeader, Stat, Table, Td } from "@/components/ui";
import { saveBankDetails } from "@/app/actions/vendor";

const LEDGER_LABEL: Record<string, [string, string]> = {
  VENDOR_PAYABLE: ["Order payable", "ऑर्डर देय"],
  VENDOR_REFUND_ADJUSTMENT: ["Refund adjustment", "रिफ़ंड समायोजन"],
  PAYOUT: ["Payout", "भुगतान"],
  ADJUSTMENT: ["Adjustment", "समायोजन"],
};

export default async function VendorFinance() {
  const { shop, profile } = await getVendorContext("/vendor/finance");
  const { t, lang } = await getT();
  const month = startOfIstMonth();
  const [bal, monthAgg, entries, payouts] = await Promise.all([
    vendorBalance(shop.id),
    db.order.aggregate({ where: { shopId: shop.id, status: "DELIVERED", deliveredAt: { gte: month } }, _sum: { itemsTotalPaise: true, commissionPaise: true, vendorPayablePaise: true }, _count: true }),
    db.ledgerEntry.findMany({ where: { account: "VENDOR", shopId: shop.id }, orderBy: { createdAt: "desc" }, take: 100, include: { order: { select: { orderNo: true } } } }),
    db.payout.findMany({ where: { party: "VENDOR", shopId: shop.id }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  return (
    <div className="space-y-4">
      <PageHeader
        title={t("vendor.finance")}
        actions={
          <a href="/vendor/finance/statement" download className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold">
            ⬇ {t("vendor.statement")} (CSV)
          </a>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t("vendor.grossOrderValue")} value={formatPaise(monthAgg._sum.itemsTotalPaise ?? 0)} hint={`${monthAgg._count} · ${pick(lang, "this month", "इस माह")}`} />
        <Stat label={t("vendor.commission")} value={formatPaise(monthAgg._sum.commissionPaise ?? 0)} hint={`${shop.commissionBps / 100}%`} />
        <Stat label={t("vendor.netPayable")} value={formatPaise(bal.payable)} hint={pick(lang, "all time", "कुल")} />
        <Stat label={t("vendor.refundAdjustments")} value={formatPaise(bal.refundAdjustments)} />
        <Stat label={t("vendor.paidOut")} value={formatPaise(bal.paidOut)} />
        <Stat label={t("vendor.balance")} value={formatPaise(bal.balance)} tone="green" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <h2 className="mb-2 font-bold">{t("vendor.statement")}</h2>
          <Table head={[t("common.date"), pick(lang, "Type", "प्रकार"), "#", t("common.amount")]}>
            {entries.map((e) => (
              <tr key={e.id}>
                <Td className="whitespace-nowrap">{formatDateTime(e.createdAt, lang)}</Td>
                <Td>{pick(lang, ...(LEDGER_LABEL[e.type] ?? [e.type, e.type]))}</Td>
                <Td>{e.order?.orderNo ?? e.memo ?? ""}</Td>
                <Td className={e.amountPaise < 0 ? "text-red-600" : "text-brand-green"}>{formatPaise(e.amountPaise)}</Td>
              </tr>
            ))}
          </Table>
        </div>
        <div className="space-y-4">
          <div>
            <h2 className="mb-2 font-bold">{t("vendor.payouts")}</h2>
            <Table head={[t("common.date"), t("common.amount"), t("common.status"), "Ref"]}>
              {payouts.map((p) => (
                <tr key={p.id}>
                  <Td>{formatDate(p.paidAt ?? p.createdAt, lang)}</Td>
                  <Td>{formatPaise(p.amountPaise)}</Td>
                  <Td>
                    <Badge tone={p.status === "PAID" ? "green" : p.status === "PENDING" ? "yellow" : "gray"}>{p.status}</Badge>
                  </Td>
                  <Td className="font-mono text-xs">{p.reference ?? ""}</Td>
                </tr>
              ))}
            </Table>
          </div>
          <Card className="p-4">
            <h2 className="mb-1 font-bold">{pick(lang, "Payout account", "भुगतान खाता")}</h2>
            <p className="mb-3 text-sm text-gray-600">
              {profile.bankAccountLast4 ? `A/c ••••${profile.bankAccountLast4} · ${profile.bankIfsc ?? ""}` : "—"} {profile.upiId && `· UPI ${profile.upiId}`}{" "}
              {profile.bankVerified ? <Badge tone="green">✓</Badge> : <Badge tone="yellow">{pick(lang, "Unverified", "असत्यापित")}</Badge>}
            </p>
            <ActionForm action={saveBankDetails} submitLabel={t("common.save")} className="grid gap-2 sm:grid-cols-2">
              <Field label={t("vreg.bankName")} required>
                <Input name="bankName" required defaultValue={profile.bankAccountName ?? ""} />
              </Field>
              <Field label={t("vreg.bankAccount")}>
                <Input name="bankAccount" inputMode="numeric" autoComplete="off" placeholder={profile.bankAccountLast4 ? `••••${profile.bankAccountLast4}` : ""} />
              </Field>
              <Field label={t("vreg.ifsc")}>
                <Input name="ifsc" defaultValue={profile.bankIfsc ?? ""} className="uppercase" />
              </Field>
              <Field label={t("vreg.upi")}>
                <Input name="upi" defaultValue={profile.upiId ?? ""} />
              </Field>
              <p className="text-xs text-gray-500 sm:col-span-2">🔒 {t("vreg.bankNote")}</p>
            </ActionForm>
          </Card>
        </div>
      </div>
    </div>
  );
}
