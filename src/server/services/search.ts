import "server-only";
import { Prisma, type ShopType } from "@prisma/client";
import { db } from "@/lib/db";
import { PLATFORM_OWN_STOCK_CATEGORY_SLUGS, PLATFORM_SHOP_SLUG } from "@/lib/platform-stock";
import { REMOVED_SHOP_SLUGS } from "@/lib/removed-shops";

export type SearchFilters = {
  q: string;
  minPricePaise?: number;
  maxPricePaise?: number;
  inStockOnly?: boolean;
  shopType?: ShopType;
  categoryId?: string;
  sort?: "relevance" | "popular" | "priceAsc" | "priceDesc" | "rating";
  townId?: string;
};

// Common Hinglish/Hindi ↔ English grocery terms so either spelling finds the product.
const SYNONYMS: Record<string, string[]> = {
  atta: ["aata", "flour", "आटा"],
  aata: ["atta", "आटा"],
  "आटा": ["atta", "flour"],
  dal: ["daal", "lentil", "दाल"],
  daal: ["dal", "दाल"],
  "दाल": ["dal", "daal"],
  doodh: ["milk", "दूध"],
  milk: ["doodh", "दूध"],
  "दूध": ["milk", "doodh"],
  chawal: ["rice", "चावल"],
  rice: ["chawal", "चावल"],
  "चावल": ["rice", "chawal"],
  cheeni: ["sugar", "chini", "चीनी"],
  chini: ["sugar", "चीनी"],
  sugar: ["cheeni", "चीनी"],
  "चीनी": ["sugar"],
  tel: ["oil", "तेल"],
  oil: ["tel", "तेल"],
  "तेल": ["oil"],
  namak: ["salt", "नमक"],
  salt: ["namak", "नमक"],
  sabun: ["soap", "साबुन"],
  soap: ["sabun", "साबुन"],
  samosa: ["samosa", "समोसा"],
  "समोसा": ["samosa"],
  mithai: ["sweets", "मिठाई"],
  sweets: ["mithai", "मिठाई"],
  "मिठाई": ["sweets", "mithai"],
  chai: ["tea", "चाय"],
  tea: ["chai", "चाय"],
  "चाय": ["tea", "chai"],
  biscuit: ["biscuits", "बिस्किट"],
  namkeen: ["snacks", "नमकीन"],
  ghee: ["घी"],
  "घी": ["ghee"],
  besan: ["gram flour", "बेसन"],
  haldi: ["turmeric", "हल्दी"],
  mirch: ["chilli", "मिर्च"],
};

export function expandQuery(q: string): string[] {
  const base = q.trim().toLowerCase();
  if (!base) return [];
  const terms = new Set([base]);
  for (const w of base.split(/\s+/)) for (const s of SYNONYMS[w] ?? []) terms.add(base.replace(w, s.toLowerCase()));
  return [...terms].slice(0, 6);
}

type Row = { id: string; score: number };

/** Trigram similarity (spelling tolerant) + substring matching across English/Hindi name, brand, tags, category. */
export async function searchProducts(f: SearchFilters, limit = 60) {
  const terms = expandQuery(f.q);
  if (!terms.length) return [];
  const likeClauses = terms.map(
    (t) => Prisma.sql`(p.name ILIKE ${"%" + t + "%"} OR p."nameHi" ILIKE ${"%" + t + "%"} OR p.brand ILIKE ${"%" + t + "%"} OR ${t} = ANY(p.tags) OR c.name ILIKE ${"%" + t + "%"} OR c."nameHi" ILIKE ${"%" + t + "%"})`,
  );
  const simExprs = terms.map(
    (t) => Prisma.sql`GREATEST(similarity(p.name, ${t}), similarity(coalesce(p."nameHi", ''), ${t}), similarity(coalesce(p.brand, ''), ${t}) * 0.8)`,
  );
  const rows = await db.$queryRaw<Row[]>`
    SELECT p.id, GREATEST(${Prisma.join(simExprs, ", ")}) AS score
    FROM products p
    JOIN categories c ON c.id = p."categoryId"
    JOIN shops s ON s.id = p."shopId"
    WHERE p.active AND NOT p."adminDisabled" AND s.status = 'ACTIVE' AND c.active
      AND s.slug NOT IN (${Prisma.join(REMOVED_SHOP_SLUGS.map((slug) => Prisma.sql`${slug}`))})
      ${f.townId ? Prisma.sql`AND s."townId" = ${f.townId}` : Prisma.empty}
      ${f.shopType ? Prisma.sql`AND s.type = ${f.shopType}::"ShopType"` : Prisma.empty}
      ${f.categoryId ? Prisma.sql`AND p."categoryId" = ${f.categoryId}` : Prisma.empty}
      AND NOT (
        c.slug IN (${Prisma.join(PLATFORM_OWN_STOCK_CATEGORY_SLUGS.map((s) => Prisma.sql`${s}`))})
        AND s.slug <> ${PLATFORM_SHOP_SLUG}
      )
      AND ( ${Prisma.join(likeClauses, " OR ")} OR GREATEST(${Prisma.join(simExprs, ", ")}) > 0.25 )
    ORDER BY score DESC
    LIMIT ${limit}`;
  if (!rows.length) return [];

  const products = await db.product.findMany({
    where: { id: { in: rows.map((r) => r.id) } },
    include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, shop: true },
  });
  const scoreOf = new Map(rows.map((r) => [r.id, Number(r.score)]));
  let list = products
    .map((p) => ({ ...p, v: p.variants[0], score: scoreOf.get(p.id) ?? 0 }))
    .filter((p) => p.v);
  if (f.minPricePaise != null) list = list.filter((p) => p.v.pricePaise >= f.minPricePaise!);
  if (f.maxPricePaise != null) list = list.filter((p) => p.v.pricePaise <= f.maxPricePaise!);
  if (f.inStockOnly) list = list.filter((p) => p.variants.some((v) => v.stock > 0));
  switch (f.sort) {
    case "popular":
      list.sort((a, b) => b.soldCount - a.soldCount);
      break;
    case "priceAsc":
      list.sort((a, b) => a.v.pricePaise - b.v.pricePaise);
      break;
    case "priceDesc":
      list.sort((a, b) => b.v.pricePaise - a.v.pricePaise);
      break;
    case "rating":
      list.sort((a, b) => b.shop.ratingAvg - a.shop.ratingAvg);
      break;
    default:
      list.sort((a, b) => b.score - a.score || b.soldCount - a.soldCount);
  }
  return list;
}

export async function searchShops(q: string, townId?: string) {
  const terms = expandQuery(q);
  if (!terms.length) return [];
  const rows = await db.$queryRaw<Row[]>`
    SELECT s.id, GREATEST(similarity(s.name, ${terms[0]}), similarity(coalesce(s."nameHi", ''), ${terms[0]})) AS score
    FROM shops s
    WHERE s.status = 'ACTIVE'
      AND s.slug NOT IN (${Prisma.join(REMOVED_SHOP_SLUGS.map((slug) => Prisma.sql`${slug}`))})
      ${townId ? Prisma.sql`AND s."townId" = ${townId}` : Prisma.empty}
      AND EXISTS (
        SELECT 1 FROM products p
        JOIN categories c ON c.id = p."categoryId"
        WHERE p."shopId" = s.id AND p.active AND NOT p."adminDisabled" AND c.active
      )
      AND (s.name ILIKE ${"%" + terms[0] + "%"} OR s."nameHi" ILIKE ${"%" + terms[0] + "%"} OR similarity(s.name, ${terms[0]}) > 0.25)
    ORDER BY score DESC LIMIT 10`;
  return db.shop.findMany({ where: { id: { in: rows.map((r) => r.id) } } });
}
