import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { inclusiveTax } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { toCsv } from "@/server/vendor";

const r = (p: number | null | undefined) => (p == null ? "" : p / 100);

function range(url: URL) {
  const d = /^\d{4}-\d{2}-\d{2}$/;
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  return {
    gte: from && d.test(from) ? new Date(`${from}T00:00:00+05:30`) : new Date(0),
    lte: to && d.test(to) ? new Date(`${to}T23:59:59.999+05:30`) : new Date(),
  };
}

export async function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return new Response("Forbidden", { status: 403 });
  const { type } = await params;
  const url = new URL(req.url);
  const when = range(url);
  let rows: unknown[][];

  switch (type) {
    case "orders": {
      const orders = await db.order.findMany({
        where: { createdAt: when },
        orderBy: { createdAt: "asc" },
        include: { customer: { select: { phone: true, name: true } }, shop: { select: { name: true } }, rider: { select: { fullName: true } } },
      });
      rows = [["Order", "Created", "Placed", "Delivered", "Status", "Customer", "Phone", "Shop", "Rider", "Method", "Payment status", "Items ₹", "Delivery ₹", "Discount ₹", "Promo ₹", "Total ₹", "GST in items ₹", "Commission %", "Commission ₹", "Vendor payable ₹", "Rider earning ₹", "Coupon", "Distance km", "Cancel/reject reason"]];
      for (const o of orders)
        rows.push([o.orderNo, formatDateTime(o.createdAt), formatDateTime(o.placedAt), formatDateTime(o.deliveredAt), o.status, o.customer.name ?? "", o.customer.phone, o.shop.name, o.rider?.fullName ?? "", o.paymentMethod, o.paymentStatus, r(o.itemsTotalPaise), r(o.deliveryFeePaise), r(o.discountPaise), r(o.promoCreditPaise), r(o.totalPaise), r(o.taxPaise), o.commissionBps / 100, r(o.commissionPaise), r(o.vendorPayablePaise), r(o.riderEarningPaise), o.couponCode ?? "", o.distanceKm.toFixed(2), o.cancelReason ?? o.rejectReason ?? o.failReason ?? ""]);
      break;
    }
    case "items": {
      const items = await db.orderItem.findMany({
        where: { order: { createdAt: when, status: "DELIVERED" } },
        include: { order: { select: { orderNo: true, deliveredAt: true, shop: { select: { name: true, gstin: true } } } }, variant: { select: { product: { select: { hsnCode: true } } } } },
      });
      rows = [["Order", "Delivered", "Shop", "Shop GSTIN", "Item", "Variant", "HSN", "Qty", "Unit ₹", "Line ₹ (incl. GST)", "GST %", "GST ₹", "Taxable ₹"]];
      for (const i of items) {
        const tax = inclusiveTax(i.lineTotalPaise, i.taxRateBps);
        rows.push([i.order.orderNo, formatDateTime(i.order.deliveredAt), i.order.shop.name, i.order.shop.gstin ?? "", i.nameSnapshot, i.variantLabel, i.variant.product.hsnCode ?? "", i.qty, r(i.unitPricePaise), r(i.lineTotalPaise), i.taxRateBps / 100, r(tax), r(i.lineTotalPaise - tax)]);
      }
      break;
    }
    case "vendor-settlement": {
      const shops = await db.shop.findMany({ where: { vendorId: { not: null } }, include: { vendor: true } });
      const sums = await db.ledgerEntry.groupBy({ by: ["shopId", "type"], where: { account: "VENDOR", createdAt: when }, _sum: { amountPaise: true } });
      const all = await db.ledgerEntry.groupBy({ by: ["shopId"], where: { account: "VENDOR" }, _sum: { amountPaise: true } });
      const orders = await db.order.groupBy({ by: ["shopId"], where: { status: "DELIVERED", deliveredAt: when }, _sum: { itemsTotalPaise: true, commissionPaise: true }, _count: true });
      const v = (id: string, t: string) => sums.find((s) => s.shopId === id && s.type === t)?._sum.amountPaise ?? 0;
      rows = [["Shop", "Owner", "Delivered orders", "Item value ₹", "Commission ₹", "Payable (period) ₹", "Refund adj. (period) ₹", "Paid out (period) ₹", "Balance due now ₹", "Payout account"]];
      for (const s of shops) {
        const o = orders.find((x) => x.shopId === s.id);
        rows.push([s.name, s.vendor?.ownerName ?? "", o?._count ?? 0, r(o?._sum.itemsTotalPaise ?? 0), r(o?._sum.commissionPaise ?? 0), r(v(s.id, "VENDOR_PAYABLE")), r(v(s.id, "VENDOR_REFUND_ADJUSTMENT")), r(-v(s.id, "PAYOUT")), r(all.find((a) => a.shopId === s.id)?._sum.amountPaise ?? 0), `${s.vendor?.bankAccountLast4 ? `••••${s.vendor.bankAccountLast4}` : ""} ${s.vendor?.upiId ?? ""}`.trim()]);
      }
      break;
    }
    case "rider-earnings": {
      const riders = await db.deliveryProfile.findMany({ include: { user: { select: { phone: true } } } });
      const sums = await db.ledgerEntry.groupBy({ by: ["riderId", "type"], where: { account: "RIDER", createdAt: when }, _sum: { amountPaise: true }, _count: true });
      const v = (id: string, t: string) => sums.find((s) => s.riderId === id && s.type === t);
      rows = [["Rider", "Phone", "Deliveries", "Earnings ₹", "Incentives ₹", "COD collected ₹", "COD deposited ₹", "Paid out ₹"]];
      for (const x of riders)
        rows.push([x.fullName, x.user.phone, v(x.id, "RIDER_EARNING")?._count ?? 0, r(v(x.id, "RIDER_EARNING")?._sum.amountPaise ?? 0), r(v(x.id, "RIDER_INCENTIVE")?._sum.amountPaise ?? 0), r(-(v(x.id, "COD_COLLECTED")?._sum.amountPaise ?? 0)), r(v(x.id, "COD_DEPOSITED")?._sum.amountPaise ?? 0), r(-(v(x.id, "PAYOUT")?._sum.amountPaise ?? 0))]);
      break;
    }
    case "payments": {
      const ps = await db.payment.findMany({ where: { createdAt: when }, orderBy: { createdAt: "asc" }, include: { order: { select: { orderNo: true } } } });
      rows = [["Created", "Order", "Provider", "Method", "Amount ₹", "Status", "Refunded ₹", "Gateway fee ₹", "Gateway order", "Gateway payment", "Error"]];
      for (const p of ps) rows.push([formatDateTime(p.createdAt), p.order.orderNo, p.provider, p.method ?? "", r(p.amountPaise), p.status, r(p.refundedPaise), r(p.gatewayFeePaise), p.gatewayOrderId ?? "", p.gatewayPaymentId ?? "", p.errorDescription ?? ""]);
      break;
    }
    case "refunds": {
      const rs = await db.refund.findMany({ where: { createdAt: when }, orderBy: { createdAt: "asc" }, include: { order: { select: { orderNo: true, paymentMethod: true } } } });
      rows = [["Created", "Processed", "Order", "Method", "Amount ₹", "Status", "Charged to vendor", "Reason", "Reference", "Notes"]];
      for (const x of rs) rows.push([formatDateTime(x.createdAt), formatDateTime(x.processedAt), x.order.orderNo, x.order.paymentMethod, r(x.amountPaise), x.status, x.chargeVendor ? "yes" : "no", x.reason, x.gatewayRefundId ?? "", x.notes ?? ""]);
      break;
    }
    case "ledger": {
      const es = await db.ledgerEntry.findMany({ where: { createdAt: when }, orderBy: { createdAt: "asc" }, include: { order: { select: { orderNo: true } }, shop: { select: { name: true } }, rider: { select: { fullName: true } } } });
      rows = [["When", "Account", "Type", "Amount ₹", "Order", "Shop", "Rider", "Payout", "Memo"]];
      for (const e of es) rows.push([formatDateTime(e.createdAt), e.account, e.type, r(e.amountPaise), e.order?.orderNo ?? "", e.shop?.name ?? "", e.rider?.fullName ?? "", e.payoutId ?? "", e.memo ?? ""]);
      break;
    }
    case "products": {
      const agg = await db.orderItem.groupBy({ by: ["productId", "nameSnapshot"], where: { order: { status: "DELIVERED", deliveredAt: when } }, _sum: { qty: true, lineTotalPaise: true }, orderBy: { _sum: { lineTotalPaise: "desc" } } });
      const prods = await db.product.findMany({ where: { id: { in: agg.map((a) => a.productId) } }, select: { id: true, shop: { select: { name: true } } } });
      const shopOf = new Map(prods.map((p) => [p.id, p.shop.name]));
      rows = [["Product", "Shop", "Units", "Revenue ₹"]];
      for (const a of agg) rows.push([a.nameSnapshot, shopOf.get(a.productId) ?? "", a._sum.qty ?? 0, r(a._sum.lineTotalPaise ?? 0)]);
      break;
    }
    case "customers": {
      const users = await db.user.findMany({ where: { role: "CUSTOMER", createdAt: { lte: when.lte } }, orderBy: { createdAt: "asc" } });
      const agg = await db.order.groupBy({ by: ["customerId"], where: { status: "DELIVERED", deliveredAt: when }, _sum: { totalPaise: true }, _count: true });
      rows = [["Name", "Phone", "Joined", "Status", "Delivered orders (period)", "Spend (period) ₹", "Promo credit ₹"]];
      for (const u of users) {
        const a = agg.find((x) => x.customerId === u.id);
        rows.push([u.name ?? "", u.phone, formatDateTime(u.createdAt), u.status, a?._count ?? 0, r(a?._sum.totalPaise ?? 0), r(u.promoCreditPaise)]);
      }
      break;
    }
    default:
      return new Response("Unknown report", { status: 404 });
  }

  const stamp = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  return new Response("\uFEFF" + toCsv(rows), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="dwaartak-${type}-${stamp}.csv"`, "cache-control": "no-store" },
  });
}
