import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { getVendorContext } from "@/server/vendor";
import { ActionForm } from "@/components/action-form";
import { ProductImage } from "@/components/store/cards";
import { Badge, EmptyState, Input, LinkButton, PageHeader, Table, Td } from "@/components/ui";
import { toggleProduct } from "@/app/actions/vendor";

export default async function VendorProducts({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams;
  const { shop } = await getVendorContext("/vendor/products");
  const { t, lang } = await getT();
  const where: Prisma.ProductWhereInput = { shopId: shop.id };
  if (sp.q) where.OR = [{ name: { contains: sp.q, mode: "insensitive" } }, { nameHi: { contains: sp.q } }, { brand: { contains: sp.q, mode: "insensitive" } }];
  const products = await db.product.findMany({
    where,
    include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, category: true },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    take: 300,
  });
  return (
    <div>
      <PageHeader
        title={t("vendor.products")}
        subtitle={`${products.length}`}
        actions={
          <>
            <LinkButton href="/vendor/products/import" variant="secondary">
              ⬆ {t("vendor.bulkImport")}
            </LinkButton>
            <LinkButton href="/vendor/products/new">+ {t("vendor.addProduct")}</LinkButton>
          </>
        }
      />
      <form className="mb-3">
        <Input name="q" defaultValue={sp.q} placeholder={t("common.search")} />
      </form>
      {products.length === 0 ? (
        <EmptyState icon="🏷️" title={t("common.none")}>
          <Link href="/vendor/products/new" className="font-semibold text-brand-green">
            + {t("vendor.addProduct")}
          </Link>
        </EmptyState>
      ) : (
        <Table head={["", t("common.name"), t("vreg.category"), t("vendor.price"), t("vendor.stock"), t("common.status"), ""]}>
          {products.map((p) => (
            <tr key={p.id} className={p.active ? "" : "opacity-60"}>
              <Td className="w-14">
                <div className="w-10 overflow-hidden rounded">
                  <ProductImage url={p.imageUrl} name={p.name} icon={p.category.icon} className="h-10" />
                </div>
              </Td>
              <Td>
                <Link href={`/vendor/products/${p.id}`} className="font-semibold">
                  {pick(lang, p.name, p.nameHi)}
                </Link>
                {p.brand && <div className="text-xs text-gray-500">{p.brand}</div>}
              </Td>
              <Td>
                {p.category.icon} {pick(lang, p.category.name, p.category.nameHi)}
              </Td>
              <Td>
                {p.variants.map((v) => (
                  <div key={v.id} className="whitespace-nowrap text-xs">
                    {v.label}: <b>{formatPaise(v.pricePaise)}</b>
                  </div>
                ))}
              </Td>
              <Td>
                {p.variants.map((v) => (
                  <div key={v.id} className={v.stock === 0 ? "text-xs font-bold text-red-600" : v.stock <= v.lowStockThreshold ? "text-xs font-bold text-yellow-700" : "text-xs"}>
                    {v.stock}
                  </div>
                ))}
              </Td>
              <Td>
                {p.adminDisabled ? <Badge tone="red">Admin disabled</Badge> : p.active ? <Badge tone="green">{t("common.active")}</Badge> : <Badge>{t("common.inactive")}</Badge>}
              </Td>
              <Td>
                <div className="flex gap-2">
                  <Link href={`/vendor/products/${p.id}`} className="text-sm font-semibold text-brand-green">
                    {t("common.edit")}
                  </Link>
                  <ActionForm action={toggleProduct}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className="text-sm text-gray-600 underline">{p.active ? t("common.hide") : t("common.show")}</button>
                  </ActionForm>
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
