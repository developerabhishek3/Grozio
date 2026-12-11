import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { getVendorContext } from "@/server/vendor";
import { PageHeader } from "@/components/ui";
import { ProductForm } from "../product-form";

export default async function NewProductPage() {
  const { shop } = await getVendorContext("/vendor/products/new");
  const { t, lang } = await getT();
  const categories = await db.category.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });
  return (
    <div className="max-w-4xl">
      <PageHeader title={t("vendor.addProduct")} />
      <ProductForm categories={categories} shopType={shop.type} lang={lang} t={t} />
    </div>
  );
}
