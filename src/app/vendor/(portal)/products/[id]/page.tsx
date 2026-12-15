import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { getVendorContext } from "@/server/vendor";
import { Alert, PageHeader } from "@/components/ui";
import { ProductForm } from "../product-form";

export default async function EditProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { shop } = await getVendorContext(`/vendor/products/${id}`);
  const { t, lang } = await getT();
  const [product, categories] = await Promise.all([
    db.product.findFirst({ where: { id, shopId: shop.id }, include: { variants: { orderBy: { sortOrder: "asc" } } } }),
    db.category.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  if (!product) notFound();
  return (
    <div className="max-w-4xl space-y-3">
      <PageHeader title={t("vendor.editProduct")} subtitle={product.name} />
      {sp.saved && <Alert tone="green">✓ {t("common.save")}</Alert>}
      {product.adminDisabled && <Alert tone="red">This product was disabled by the DwaarTak team and is hidden from customers.</Alert>}
      <ProductForm product={product} categories={categories} shopType={shop.type} lang={lang} t={t} />
    </div>
  );
}
