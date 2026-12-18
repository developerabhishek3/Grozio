import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { adminSaveProduct } from "@/app/actions/admin";
import { ProductForm } from "@/app/vendor/(portal)/products/product-form";
import { Alert, PageHeader } from "@/components/ui";

export const metadata = { title: "Edit product" };

export default async function AdminProductEdit({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ t, lang }, product, categories] = await Promise.all([
    getT(),
    db.product.findUnique({
      where: { id },
      include: {
        shop: { select: { id: true, name: true, slug: true, type: true, vendorId: true } },
        variants: { orderBy: { sortOrder: "asc" } },
        category: true,
      },
    }),
    db.category.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  if (!product) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title={`Edit · ${product.name}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link href={`/admin/shops/${product.shop.id}`} className="text-brand-green">
              {product.shop.name}
            </Link>
            <span>·</span>
            <Link href={`/products/${product.id}`} className="text-brand-green">
              View on store
            </Link>
            {!product.shop.vendorId && <span className="rounded bg-yellow-100 px-1.5 py-0.5 text-xs text-yellow-900">No vendor login attached</span>}
          </span>
        }
      />
      {!product.shop.vendorId && (
        <Alert tone="yellow">
          This product belongs to <b>{product.shop.name}</b>, but no shopkeeper account is linked yet. As Super Admin you can still update price, stock, and details here.
        </Alert>
      )}
      <ProductForm
        product={product}
        categories={categories}
        shopType={product.shop.type}
        lang={lang}
        t={t}
        action={adminSaveProduct}
        submitLabel="Save product"
      />
    </div>
  );
}
