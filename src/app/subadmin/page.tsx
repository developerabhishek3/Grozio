import Link from "next/link";
import type { OrderStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { requireSubadmin } from "@/server/subadmin";
import { SubadminRefresh } from "@/components/subadmin-refresh";
import { VendorContact } from "@/components/vendor-contact";
import { StatusBadge } from "@/components/status-badge";
import { Card, EmptyState, Input, PageHeader, Select, cn } from "@/components/ui";

export const metadata = { title: "Orders" };

const TABS: Record<string, OrderStatus[] | null> = {
  new: ["PLACED", "CANCELLATION_REQUESTED"],
  active: ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP"],
  delivery: ["RIDER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERY_FAILED"],
  all: null,
};

export default async function SubadminOrders({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string; shop?: string; page?: string }>;
}) {
  await requireSubadmin("/subadmin");
  const sp = await searchParams;
  const { t, lang } = await getT();
  const tab = sp.tab && Object.hasOwn(TABS, sp.tab) ? sp.tab : "new";
  const statuses = TABS[tab];
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const shopId = typeof sp.shop === "string" ? sp.shop : "";
  const page = Math.max(1, Math.min(10000, Number.parseInt(sp.page ?? "1", 10) || 1));
  const size = 30;
  const where: Prisma.OrderWhereInput = {
    placedAt: { not: null },
    ...(statuses ? { status: { in: statuses } } : {}),
    ...(shopId ? { shopId } : {}),
    ...(q
      ? {
          OR: [
            { orderNo: { contains: q.replace(/^#/, ""), mode: "insensitive" } },
            { shop: { name: { contains: q, mode: "insensitive" } } },
            { customer: { name: { contains: q, mode: "insensitive" } } },
            { customer: { phone: { contains: q } } },
          ],
        }
      : {}),
  };
  const [orders, total, counts, shops] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { placedAt: statuses ? "asc" : "desc" },
      skip: (page - 1) * size,
      take: size,
      include: {
        items: true,
        customer: { select: { name: true } },
        shop: {
          select: {
            name: true, nameHi: true, addressLine: true, landmark: true, contactPhone: true,
            vendor: { select: { ownerName: true, user: { select: { phone: true, name: true } } } },
          },
        },
      },
    }),
    db.order.count({ where }),
    Promise.all(Object.values(TABS).map((s) => (s ? db.order.count({ where: { status: { in: s }, placedAt: { not: null } } }) : Promise.resolve(null)))),
    db.shop.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const labels: Record<string, string> = {
    new: pick(lang, "Needs attention", "कार्रवाई बाकी"),
    active: pick(lang, "Preparing", "तैयारी में"),
    delivery: pick(lang, "Delivery", "डिलीवरी"),
    all: pick(lang, "All orders", "सभी ऑर्डर"),
  };
  const href = (nextTab: string, nextPage = 1) => {
    const params = new URLSearchParams({ tab: nextTab });
    if (q) params.set("q", q);
    if (shopId) params.set("shop", shopId);
    if (nextPage > 1) params.set("page", String(nextPage));
    return `/subadmin?${params}`;
  };
  const now = new Date();

  return (
    <div>
      <SubadminRefresh />
      <PageHeader
        title={pick(lang, "Order processing", "ऑर्डर प्रोसेसिंग")}
        subtitle={pick(lang, "Accept new orders, call the vendor, and update each order as it progresses.", "नए ऑर्डर स्वीकार करें, वेंडर को कॉल करें और ऑर्डर की स्थिति अपडेट करें।")}
      />
      <div className="mb-3 flex flex-wrap gap-2">
        {Object.keys(TABS).map((k, i) => (
          <Link key={k} href={href(k)} className={cn("inline-flex min-h-10 items-center rounded-full px-4 py-1.5 text-sm font-semibold", tab === k ? "bg-brand-green text-white" : "border bg-white")}>
            {labels[k]} {counts[i] !== null && <span className="ml-1 opacity-80">({counts[i]})</span>}
          </Link>
        ))}
      </div>
      <form className="mb-4 flex flex-wrap gap-2" action="/subadmin">
        <input type="hidden" name="tab" value={tab} />
        <Input name="q" defaultValue={q} className="min-w-0 flex-1 basis-48" placeholder={pick(lang, "Search order, shop, or customer", "ऑर्डर, दुकान या ग्राहक खोजें")} aria-label={pick(lang, "Search orders", "ऑर्डर खोजें")} />
        <Select name="shop" defaultValue={shopId} className="w-full sm:w-56" aria-label={pick(lang, "Shop", "दुकान")}>
          <option value="">{pick(lang, "All shops", "सभी दुकानें")}</option>
          {shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
        <button className="min-h-11 rounded-lg bg-gray-900 px-4 text-sm font-semibold text-white">{pick(lang, "Search", "खोजें")}</button>
        {(q || shopId) && <Link href={`/subadmin?tab=${tab}`} className="inline-flex items-center px-2 text-sm text-brand-green">{pick(lang, "Clear", "हटाएँ")}</Link>}
      </form>
      {orders.length === 0 ? (
        <EmptyState icon="📦" title={pick(lang, "No orders here", "यहाँ कोई ऑर्डर नहीं है")} />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {orders.map((o) => (
            <Card key={o.id} className={cn("flex min-w-0 flex-col p-4", o.status === "PLACED" && "border-2 border-brand-yellow", o.status === "CANCELLATION_REQUESTED" && "border-2 border-red-400")}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Link href={`/subadmin/orders/${o.id}`} className="font-mono font-bold text-brand-green">#{o.orderNo}</Link>
                  <span className="ml-2 text-xs text-gray-500">{formatDateTime(o.placedAt, lang)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {o.status === "PLACED" && o.acceptDeadline && o.acceptDeadline < now && (
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">{pick(lang, "Overdue", "देरी")}</span>
                  )}
                  <StatusBadge status={o.status} label={t(`status.${o.status}`)} />
                </div>
              </div>
              <div className="rounded-lg bg-gray-50 p-3"><VendorContact shop={o.shop} lang={lang} /></div>
              <ul className="my-3 space-y-1 text-sm">
                {o.items.map((i) => <li key={i.id}><b>{i.qty} ×</b> {pick(lang, i.nameSnapshot, i.nameHiSnapshot)} <span className="text-gray-500">({i.variantLabel})</span></li>)}
              </ul>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
                <div>
                  <b>{formatPaise(o.totalPaise)}</b> · {o.paymentMethod}
                  <div className="text-xs text-gray-600">{o.customer.name ?? "—"}</div>
                </div>
                <Link href={`/subadmin/orders/${o.id}`} className="inline-flex min-h-11 items-center rounded-lg bg-brand-green px-4 font-semibold text-white">
                  {pick(lang, "Process order", "ऑर्डर प्रोसेस करें")} →
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
      {total > size && (
        <div className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link className="text-brand-green" href={href(tab, page - 1)}>← {pick(lang, "Previous", "पिछला")}</Link> : <span />}
          <span>{page} / {Math.ceil(total / size)}</span>
          {page * size < total ? <Link className="text-brand-green" href={href(tab, page + 1)}>{pick(lang, "Next", "अगला")} →</Link> : <span />}
        </div>
      )}
    </div>
  );
}
