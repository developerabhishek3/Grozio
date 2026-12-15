import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/time";
import { toCsv } from "@/server/vendor";

/** Vendor settlement statement — every delivered order and ledger movement for the caller's own shop. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "VENDOR") return new Response("Forbidden", { status: 403 });
  const profile = await db.vendorProfile.findUnique({ where: { userId: user.id } });
  const shop = profile ? await db.shop.findFirst({ where: { vendorId: profile.id } }) : null;
  if (!shop) return new Response("Forbidden", { status: 403 });

  const entries = await db.ledgerEntry.findMany({
    where: { account: "VENDOR", shopId: shop.id },
    orderBy: { createdAt: "asc" },
    include: { order: { select: { orderNo: true, itemsTotalPaise: true, commissionPaise: true, commissionBps: true, paymentMethod: true } } },
  });
  let running = 0;
  const rows: unknown[][] = [["Date (IST)", "Type", "Order", "Payment", "Item value (₹)", "Commission %", "Commission (₹)", "Amount (₹)", "Running balance (₹)", "Memo"]];
  for (const e of entries) {
    running += e.amountPaise;
    rows.push([
      formatDateTime(e.createdAt),
      e.type,
      e.order?.orderNo ?? "",
      e.order?.paymentMethod ?? "",
      e.order && e.type === "VENDOR_PAYABLE" ? e.order.itemsTotalPaise / 100 : "",
      e.order && e.type === "VENDOR_PAYABLE" ? e.order.commissionBps / 100 : "",
      e.order && e.type === "VENDOR_PAYABLE" ? e.order.commissionPaise / 100 : "",
      e.amountPaise / 100,
      running / 100,
      e.memo ?? "",
    ]);
  }
  return new Response("\uFEFF" + toCsv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="dwaartak-statement-${shop.slug}.csv"`,
      "cache-control": "no-store",
    },
  });
}
