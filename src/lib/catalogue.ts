import { PLATFORM_SHOP_SLUG } from "@/lib/platform-stock";

/** Normalize product titles so cross-shop near-duplicates collapse on browse. */
export function normalizeProductNameKey(name: string): string {
  let s = name.trim().toLowerCase();
  // Preserve distinct price options written in parentheses, such as Milk (₹50/kg).
  const priceOption = s.match(/\(₹\s*(\d+(?:\.\d+)?)\s*\/\s*(kg|l)\)/);
  // Drop shop / kitchen tags: "(Dhaba)", "(Bikaner)", "(Shankar)"
  s = s.replace(/\([^)]*\)/g, " ");
  // Drop pack sizes: "750 ml", "250 g", "1 L", "500ml"
  s = s.replace(/\b\d+(\.\d+)?\s*(ml|l|g|kg|pcs?|pack|glass|cup|plate|pc|litre|liter)\b/gi, " ");
  s = s.replace(/\b\d+(ml|l|g|kg)\b/gi, " ");
  s = s.replace(/[^a-z0-9\u0900-\u097f]+/g, " ").replace(/\s+/g, " ").trim();

  const aliases: Record<string, string> = {
    "lassi sweet": "sweet lassi",
    lassi: "sweet lassi",
    "bisleri water": "bisleri",
    tea: "tata tea gold",
    "tata tea": "tata tea gold",
  };
  const key = aliases[s] ?? s;
  return priceOption ? `${key} ₹${priceOption[1]}/${priceOption[2]}` : key;
}

type DedupeProduct = {
  id?: string;
  name: string;
  shopId: string;
  soldCount?: number | null;
  variants: { pricePaise: number }[];
  shop?: { slug?: string | null } | null;
};

function specificity(name: string): number {
  // Prefer branded / fuller titles over bare "Tea" or "Lassi".
  return name.replace(/\([^)]*\)/g, "").trim().length;
}

function isPlatformShop(p: DedupeProduct, preferredShopIds?: Set<string>): boolean {
  if (preferredShopIds?.has(p.shopId)) return true;
  return p.shop?.slug === PLATFORM_SHOP_SLUG;
}

function scoreBetter(a: DedupeProduct, b: DedupeProduct, orderableShopIds?: Set<string>, preferredShopIds?: Set<string>): boolean {
  const aOrderable = orderableShopIds?.has(a.shopId) ?? true;
  const bOrderable = orderableShopIds?.has(b.shopId) ?? true;
  if (aOrderable !== bOrderable) return aOrderable;
  // Own-stock (DwaarTak Fresh) always wins ties for milk / veg / fruit duplicates.
  const aPlat = isPlatformShop(a, preferredShopIds);
  const bPlat = isPlatformShop(b, preferredShopIds);
  if (aPlat !== bPlat) return aPlat;
  // Prefer "Tata Tea Gold 250 g" over bare "Tea" when they collapse to the same key.
  const aSpec = specificity(a.name);
  const bSpec = specificity(b.name);
  if (aSpec !== bSpec) return aSpec > bSpec;
  const aPrice = a.variants[0]?.pricePaise ?? Number.MAX_SAFE_INTEGER;
  const bPrice = b.variants[0]?.pricePaise ?? Number.MAX_SAFE_INTEGER;
  if (aPrice !== bPrice) return aPrice < bPrice;
  return (a.soldCount ?? 0) > (b.soldCount ?? 0);
}

/**
 * Prefer one listing per product when browsing across shops (category / home / search).
 * Groups by normalized name so "Nimbu Pani (Dhaba)" and "Thums Up 750 ml"
 * do not appear beside the base listing. Shop-scoped catalogues are unchanged.
 */
export function dedupeProductsByName<T extends DedupeProduct>(
  products: T[],
  orderableShopIds?: Set<string>,
  preferredShopIds?: Set<string>,
): T[] {
  const best = new Map<string, T>();
  for (const p of products) {
    const key = normalizeProductNameKey(p.name);
    if (!key) continue;
    const prev = best.get(key);
    if (!prev || scoreBetter(p, prev, orderableShopIds, preferredShopIds)) best.set(key, p);
  }
  const keep = new Set(best.values());
  return products.filter((p) => keep.has(p));
}

/**
 * Everyday items Niwari households buy repeatedly — higher = more “daily use”.
 * Matched via normalizeProductNameKey (and substring contains).
 */
const EVERYDAY_STAPLE_RANK: Record<string, number> = {
  "aashirvaad atta": 100,
  "chakki atta": 99,
  "pillsbury atta": 98,
  "whole wheat atta": 97,
  atta: 96,
  "amul milk": 95,
  "toned milk": 94,
  milk: 93,
  bread: 92,
  "basmati rice": 91,
  "sona masoori rice": 90,
  rice: 89,
  "toor dal": 88,
  "moong dal": 87,
  "chana dal": 86,
  "masoor dal": 85,
  "mustard oil": 84,
  "refined sunflower oil": 83,
  "sunflower oil": 82,
  "desi ghee": 81,
  onion: 80,
  tomato: 79,
  potato: 78,
  eggs: 77,
  egg: 77,
  curd: 76,
  dahi: 76,
  butter: 75,
  paneer: 74,
  "tata tea gold": 73,
  sugar: 72,
  salt: 71,
  "bathing soap": 70,
  "lifebuoy soap": 70,
  "detergent powder": 69,
  "surf excel": 69,
  "dishwash liquid": 68,
  "vim dishwash": 68,
  "parle g": 67,
  "parle g family": 67,
  banana: 66,
  apple: 65,
  "green chilli": 64,
  ginger: 63,
  garlic: 62,
  "mineral water": 61,
  bisleri: 61,
  "garam masala": 60,
  "turmeric powder": 59,
  "red chilli powder": 58,
  "cumin seeds": 57,
  pepsi: 50,
  "thums up": 50,
  "coca cola": 49,
  horlicks: 48,
  bournvita: 47,
};

/** Score for home “popular / recommended” — everyday staples first, then soldCount. */
export function everydayStapleScore(name: string): number {
  const key = normalizeProductNameKey(name);
  if (!key) return 0;
  if (EVERYDAY_STAPLE_RANK[key] != null) return EVERYDAY_STAPLE_RANK[key]!;
  // Multi-word / long patterns only (avoids "onion" matching "spring onion").
  let best = 0;
  for (const [pattern, score] of Object.entries(EVERYDAY_STAPLE_RANK)) {
    if (pattern.includes(" ") || pattern.length >= 10) {
      if (key.includes(pattern)) best = Math.max(best, score);
    }
  }
  return best;
}

/** Dedupe, then rank by everyday-use score + soldCount for home rails. */
export function pickEverydayStaples<T extends DedupeProduct>(
  products: T[],
  limit: number,
  orderableShopIds?: Set<string>,
  excludeIds?: Set<string>,
  preferredShopIds?: Set<string>,
): T[] {
  const pool = excludeIds?.size ? products.filter((p) => !p.id || !excludeIds.has(p.id)) : products;
  const unique = dedupeProductsByName(pool, orderableShopIds, preferredShopIds);
  return [...unique]
    .sort((a, b) => {
      const score = everydayStapleScore(b.name) - everydayStapleScore(a.name);
      if (score !== 0) return score;
      return (b.soldCount ?? 0) - (a.soldCount ?? 0);
    })
    .filter((p) => everydayStapleScore(p.name) > 0 || (p.soldCount ?? 0) > 0)
    .slice(0, limit);
}

/**
 * Categories left out of the customer category menus for now.
 * Their products stay on sale in shop pages and search; remove a slug to show it again.
 */
export const MENU_HIDDEN_CATEGORY_SLUGS: string[] = ["bakery"];
