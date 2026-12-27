/** Platform-owned shop that sells DwaarTak own-stock produce & dairy. */
export const PLATFORM_SHOP_SLUG = "dwaartak-fresh";

/**
 * Categories fulfilled only from DwaarTak own stock (not partner kirana).
 * Partner shops may keep historical rows, but customer browse/checkout must not sell them.
 */
export const PLATFORM_OWN_STOCK_CATEGORY_SLUGS = ["vegetables", "fruits", "fruits-vegetables", "dairy-bread"] as const;

export type PlatformOwnStockCategorySlug = (typeof PLATFORM_OWN_STOCK_CATEGORY_SLUGS)[number];

export function isPlatformOwnStockCategory(slug: string | null | undefined): boolean {
  return !!slug && (PLATFORM_OWN_STOCK_CATEGORY_SLUGS as readonly string[]).includes(slug);
}
