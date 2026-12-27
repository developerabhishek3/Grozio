import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { absoluteUrl } from "@/lib/seo";
import { REMOVED_SHOP_SLUGS } from "@/lib/removed-shops";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const town = await db.town.findFirst({ where: { active: true }, orderBy: { createdAt: "asc" } });
  const shopWhere = {
    status: "ACTIVE" as const,
    slug: { notIn: [...REMOVED_SHOP_SLUGS] },
    ...(town ? { townId: town.id } : {}),
  };
  const productWhere = {
    active: true,
    adminDisabled: false,
    category: { active: true },
    shop: shopWhere,
    variants: { some: { active: true } },
  };

  const [shops, products, categories] = await Promise.all([
    db.shop.findMany({
      where: {
        ...shopWhere,
        products: { some: { active: true, adminDisabled: false, category: { active: true } } },
      },
      select: { slug: true, updatedAt: true },
    }),
    db.product.findMany({
      where: productWhere,
      select: { id: true, updatedAt: true },
      orderBy: { id: "asc" },
      take: 49000,
    }),
    db.category.findMany({
      where: { active: true },
      select: { slug: true },
    }),
  ]);

  const pages = [
    "/",
    "/shops",
    "/food",
    "/categories",
    "/offers",
    "/about",
    "/contact",
    "/faq",
    "/help",
    "/terms",
    "/privacy",
    "/refund-policy",
  ];

  return [
    ...pages.map((path) => ({
      url: absoluteUrl(path),
      changeFrequency: path === "/" ? ("daily" as const) : ("weekly" as const),
      priority: path === "/" ? 1 : ["/shops", "/food", "/categories"].includes(path) ? 0.9 : 0.5,
    })),
    ...categories.map((c) => ({
      url: absoluteUrl(`/categories/${encodeURIComponent(c.slug)}`),
      priority: 0.7,
    })),
    ...shops.map((s) => ({
      url: absoluteUrl(`/shops/${encodeURIComponent(s.slug)}`),
      lastModified: s.updatedAt,
      priority: 0.8,
    })),
    ...products.map((p) => ({
      url: absoluteUrl(`/products/${encodeURIComponent(p.id)}`),
      lastModified: p.updatedAt,
      priority: 0.6,
    })),
  ];
}
