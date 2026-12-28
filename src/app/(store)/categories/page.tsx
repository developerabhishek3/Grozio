import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { MENU_HIDDEN_CATEGORY_SLUGS } from "@/lib/catalogue";
import { PageHeader } from "@/components/ui";

export async function generateMetadata() {
  const { t } = await getT();
  return pageMetadata({ title: t("nav.categories"), description: "Browse food, sweets, groceries, fruits, vegetables and daily essentials on DwaarTak in Niwari.", path: "/categories" });
}

export default async function CategoriesPage() {
  const { t, lang } = await getT();
  const categories = await db.category.findMany({
    where: { active: true, slug: { notIn: MENU_HIDDEN_CATEGORY_SLUGS } },
    orderBy: { sortOrder: "asc" },
    include: { _count: { select: { products: { where: { active: true, adminDisabled: false, shop: { status: "ACTIVE" } } } } } },
  });
  return (
    <div>
      <PageHeader title={t("nav.categories")} />
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
        {categories.map((c) => (
          <Link key={c.id} href={`/categories/${c.slug}`} className="flex flex-col items-center rounded-xl border border-gray-200 bg-white p-3 text-center hover:border-brand-green">
            <span className="text-4xl" aria-hidden>
              {c.icon}
            </span>
            <span className="mt-2 text-sm font-semibold leading-tight">{pick(lang, c.name, c.nameHi)}</span>
            <span className="text-xs text-gray-500">
              {c._count.products} {t("common.items")}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
