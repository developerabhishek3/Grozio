import { istDayKey } from "@/lib/time";
import { PageHeader, Card, Input } from "@/components/ui";

export const metadata = { title: "Reports" };

const REPORTS = [
  ["orders", "Orders", "Every order with customer, shop, status, amounts, commission and rider"],
  ["items", "Order items", "Line items with GST rate and tax component (for GST working)"],
  ["vendor-settlement", "Vendor settlement", "Per-shop delivered value, commission, refund adjustments, payouts and balance"],
  ["rider-earnings", "Rider earnings", "Per-rider deliveries, earnings, incentives, COD collected/deposited, payouts"],
  ["payments", "Payments", "Gateway and COD payments with status and gateway ids"],
  ["refunds", "Refunds", "All refunds with status and reference"],
  ["ledger", "Ledger", "Complete immutable ledger"],
  ["products", "Product performance", "Units sold and revenue per product (delivered orders)"],
  ["customers", "Customers", "Customers with order count and delivered spend"],
] as const;

export default function AdminReports() {
  const today = istDayKey(new Date());
  const monthStart = `${today.slice(0, 8)}01`;
  return (
    <div className="max-w-4xl">
      <PageHeader title="Reports" subtitle="CSV exports (UTF-8, open in Excel/Sheets). Dates are in IST." />
      <div className="grid gap-3 md:grid-cols-2">
        {REPORTS.map(([key, title, desc]) => (
          <Card key={key} className="p-4">
            <h2 className="font-bold">{title}</h2>
            <p className="mb-2 text-sm text-gray-600">{desc}</p>
            <form action={`/admin/reports/${key}`} method="get" className="flex flex-wrap items-center gap-2">
              <Input type="date" name="from" defaultValue={monthStart} className="w-40 py-1" />
              <Input type="date" name="to" defaultValue={today} className="w-40 py-1" />
              <button className="rounded-lg bg-brand-green px-3 py-1.5 text-sm font-semibold text-white">⬇ CSV</button>
            </form>
          </Card>
        ))}
      </div>
    </div>
  );
}
