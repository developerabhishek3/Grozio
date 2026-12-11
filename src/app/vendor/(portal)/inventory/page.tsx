import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { getVendorContext } from "@/server/vendor";
import { ActionForm } from "@/components/action-form";
import { EmptyState, Input, PageHeader, Table, Td, cn } from "@/components/ui";
import { updateStock } from "@/app/actions/vendor";

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ filter?: string; q?: string }> }) {
  const sp = await searchParams;
  const { shop } = await getVendorContext("/vendor/inventory");
  const { t, lang } = await getT();
  const where: Prisma.ProductVariantWhereInput = { active: true, product: { shopId: shop.id } };
  if (sp.filter === "out") where.stock = 0;
  if (sp.q) where.product = { shopId: shop.id, name: { contains: sp.q, mode: "insensitive" } };
  let variants = await db.productVariant.findMany({
    where,
    include: { product: { select: { name: true, nameHi: true, active: true } } },
    orderBy: [{ stock: "asc" }, { product: { name: "asc" } }],
    take: 500,
  });
  if (sp.filter === "low") variants = variants.filter((v) => v.stock > 0 && v.stock <= v.lowStockThreshold);

  const filters = [
    ["all", pick(lang, "All", "सभी")],
    ["low", t("vendor.lowStock")],
    ["out", t("vendor.outOfStock")],
  ];
  return (
    <div>
      <PageHeader title={t("vendor.inventory")} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {filters.map(([k, l]) => (
          <Link key={k} href={`/vendor/inventory?filter=${k}`} className={cn("rounded-full px-3 py-1 text-sm font-semibold", (sp.filter ?? "all") === k ? "bg-brand-green text-white" : "border bg-white")}>
            {l}
          </Link>
        ))}
        <form className="ml-auto">
          <input type="hidden" name="filter" value={sp.filter ?? "all"} />
          <Input name="q" defaultValue={sp.q} placeholder={t("common.search")} className="w-56" />
        </form>
      </div>
      {variants.length === 0 ? (
        <EmptyState icon="📋" title={t("common.none")} />
      ) : (
        <Table head={[t("common.name"), t("vendor.price"), t("vendor.stock"), t("vendor.updateStock")]}>
          {variants.map((v) => (
            <tr key={v.id} className={v.product.active ? "" : "opacity-50"}>
              <Td>
                {pick(lang, v.product.name, v.product.nameHi)} <span className="text-gray-500">({v.label})</span>
              </Td>
              <Td>{formatPaise(v.pricePaise)}</Td>
              <Td className={cn("font-bold", v.stock === 0 ? "text-red-600" : v.stock <= v.lowStockThreshold ? "text-yellow-700" : "")}>{v.stock}</Td>
              <Td>
                <ActionForm action={updateStock} className="flex items-center gap-2">
                  <input type="hidden" name="variantId" value={v.id} />
                  <Input name="stock" type="number" min={0} defaultValue={v.stock} className="w-24 py-1" />
                  <button className="rounded-lg bg-brand-green px-3 py-1.5 text-sm font-semibold text-white">✓</button>
                </ActionForm>
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
