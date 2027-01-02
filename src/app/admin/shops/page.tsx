import Link from "next/link";
import type { Prisma, ShopStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { Badge, Input, LinkButton, PageHeader, Table, Td, cn } from "@/components/ui";
import { ShopOpenControls } from "@/components/staff/shop-open-controls";
import { getSettings } from "@/server/settings";
import { shopGate } from "@/server/shop-availability";
import { SHOP_TONE } from "./shared";

export const metadata = { title: "Shops" };

const STATUSES: ShopStatus[] = ["LEAD", "PENDING", "ACTIVE", "SUSPENDED", "DEACTIVATED"];
const OPEN_LABELS = {
  openNow: "Open now",
  closedNow: "Closed now",
  openShop: "Open shop",
  closeShop: "Close shop",
  useHours: "Use daily hours",
  confirmOpen: "Open this shop now so customers can order?",
  confirmClose: "Close this shop now and stop new orders?",
  activateFirst: "Activate the shop before opening it.",
};

export default async function AdminShops({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const sp = await searchParams;
  const where: Prisma.ShopWhereInput = {};
  if (sp.status && STATUSES.includes(sp.status as ShopStatus)) where.status = sp.status as ShopStatus;
  if (sp.q) where.name = { contains: sp.q, mode: "insensitive" };
  const [shops, settings] = await Promise.all([
    db.shop.findMany({
      where,
      include: { vendor: { include: { user: { select: { phone: true } } } }, zone: { select: { name: true } }, _count: { select: { products: true, orders: true } } },
      orderBy: [{ status: "asc" }, { name: "asc" }],
    }),
    getSettings(),
  ]);
  return (
    <div>
      <PageHeader title="Shops" subtitle={`${shops.length} shown`} actions={<LinkButton href="/admin/shops/new">+ Add shop lead</LinkButton>} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {["", ...STATUSES].map((s) => (
          <Link key={s} href={s ? `/admin/shops?status=${s}` : "/admin/shops"} className={cn("rounded-full px-3 py-1 text-sm font-semibold", (sp.status ?? "") === s ? "bg-brand-green text-white" : "border bg-white")}>
            {s || "All"}
          </Link>
        ))}
        <form className="ml-auto">
          <Input name="q" defaultValue={sp.q} placeholder="Search shops" className="w-56" />
        </form>
      </div>
      <Table head={["Shop", "Type", "Status", <span key="open" className="hidden md:inline">Open / close</span>, "Verification", "Vendor", "Zone", "Commission", "Products / orders"]}>
        {shops.map((s) => (
          <tr key={s.id}>
            <Td>
              <Link href={`/admin/shops/${s.id}`} className="font-semibold text-brand-green">
                {s.name}
              </Link>
              {s.featured && <Badge tone="purple" className="ml-1">Featured</Badge>}
              <div className="text-xs text-gray-500">{s.addressLine}</div>
              <div className="mt-2 md:hidden">
                <ShopOpenControls shopId={s.id} status={s.status} gate={shopGate(s, settings)} override={s.openOverride} labels={OPEN_LABELS} />
              </div>
            </Td>
            <Td>{s.type}</Td>
            <Td>
              <Badge tone={SHOP_TONE[s.status]}>{s.status}</Badge>
            </Td>
            <Td className="hidden md:table-cell">
              <ShopOpenControls shopId={s.id} status={s.status} gate={shopGate(s, settings)} override={s.openOverride} labels={OPEN_LABELS} />
            </Td>
            <Td className="text-xs">
              <div>{s.ownerVerified ? "✅" : "⬜"} Owner</div>
              <div>{s.complianceVerified ? "✅" : "⬜"} Compliance</div>
            </Td>
            <Td className="text-xs">{s.vendor ? `${s.vendor.ownerName} · ${s.vendor.user.phone}` : "—"}</Td>
            <Td>{s.zone?.name ?? "—"}</Td>
            <Td>{s.commissionBps / 100}%</Td>
            <Td>
              {s._count.products} / {s._count.orders}
            </Td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
