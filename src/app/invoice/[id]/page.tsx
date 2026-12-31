import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { formatPaise, inclusiveTax } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { displayPhone } from "@/lib/phone";
import { getSettings } from "@/server/settings";
import { PrintButton } from "./print-button";

export const metadata = { title: "Invoice", robots: { index: false } };

/** Printable tax invoice/receipt. Visible to the customer, the shop's vendor and Super Admin. */
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/invoice/${id}`);
  const order = await db.order.findUnique({
    where: { id },
    include: { items: true, shop: { include: { vendor: true } }, payments: { orderBy: { createdAt: "desc" }, take: 1 }, customer: true },
  });
  if (!order) notFound();
  const allowed = user.role === "ADMIN" || user.role === "SUBADMIN" || order.customerId === user.id || order.shop.vendor?.userId === user.id;
  if (!allowed) notFound();
  const s = await getSettings();
  const addr = order.addressSnapshot as Record<string, string | null>;
  const pay = order.payments[0];

  return (
    <div className="mx-auto max-w-2xl bg-white p-6 text-sm print:p-0">
      <div className="no-print mb-4 flex justify-end">
        <PrintButton />
      </div>
      <div className="flex justify-between border-b pb-3">
        <div>
          <div className="text-2xl font-black">{s.brand.name}</div>
          <div className="text-xs text-gray-600">Marketplace facilitator · {s.brand.supportEmail}</div>
          {s.brand.supportPhone && <div className="text-xs text-gray-600">{displayPhone(s.brand.supportPhone)}</div>}
          {s.tax.platformGstin && <div className="text-xs">GSTIN: {s.tax.platformGstin}</div>}
        </div>
        <div className="text-right">
          <div className="font-bold">TAX INVOICE / RECEIPT</div>
          <div>
            No. {s.tax.invoicePrefix}-{order.orderNo}
          </div>
          <div>{formatDateTime(order.placedAt ?? order.createdAt)}</div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 border-b py-3">
        <div>
          <div className="text-xs font-bold uppercase text-gray-500">Sold by</div>
          <div className="font-semibold">{order.shop.name}</div>
          <div>{order.shop.addressLine}</div>
          {order.shop.gstin && <div>GSTIN: {order.shop.gstin}</div>}
          {order.shop.fssaiNo && <div>FSSAI: {order.shop.fssaiNo}</div>}
        </div>
        <div>
          <div className="text-xs font-bold uppercase text-gray-500">Deliver to</div>
          <div className="font-semibold">{addr.contactName}</div>
          <div>{[addr.house, addr.locality, addr.road, addr.landmark, addr.city, addr.pinCode].filter(Boolean).join(", ")}</div>
        </div>
      </div>
      <table className="mt-3 w-full">
        <thead className="border-b text-left text-xs uppercase text-gray-500">
          <tr>
            <th className="py-1">Item</th>
            <th>Qty</th>
            <th>Rate</th>
            <th>GST</th>
            <th className="text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((i) => (
            <tr key={i.id} className="border-b">
              <td className="py-1">
                {i.nameSnapshot} ({i.variantLabel})
              </td>
              <td>{i.qty}</td>
              <td>{formatPaise(i.unitPricePaise)}</td>
              <td>
                {i.taxRateBps / 100}% ({formatPaise(inclusiveTax(i.lineTotalPaise, i.taxRateBps))})
              </td>
              <td className="text-right">{formatPaise(i.lineTotalPaise)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="ml-auto mt-3 w-64 space-y-0.5">
        <div className="flex justify-between">
          <span>Items (incl. GST)</span>
          <span>{formatPaise(order.itemsTotalPaise)}</span>
        </div>
        <div className="flex justify-between">
          <span>Delivery fee</span>
          <span>{formatPaise(order.deliveryFeePaise)}</span>
        </div>
        {order.discountPaise > 0 && (
          <div className="flex justify-between">
            <span>Discount ({order.couponCode})</span>
            <span>− {formatPaise(order.discountPaise)}</span>
          </div>
        )}
        {order.promoCreditPaise > 0 && (
          <div className="flex justify-between">
            <span>Promo credit</span>
            <span>− {formatPaise(order.promoCreditPaise)}</span>
          </div>
        )}
        <div className="flex justify-between border-t pt-1 text-base font-bold">
          <span>Total</span>
          <span>{formatPaise(order.totalPaise)}</span>
        </div>
        <div className="text-xs text-gray-600">GST included: {formatPaise(order.taxPaise)}</div>
      </div>
      <div className="mt-4 border-t pt-2 text-xs text-gray-600">
        Payment: {order.paymentMethod === "COD" ? "Cash on delivery" : `Online (${pay?.method ?? "—"})`} · Status: {order.paymentStatus}
        {pay?.gatewayPaymentId && <> · Ref: {pay.gatewayPaymentId}</>}
      </div>
      <p className="mt-2 text-[11px] text-gray-500">This invoice is generated electronically. Tax treatment to be confirmed with a CA per the marketplace&apos;s GST registration.</p>
    </div>
  );
}
