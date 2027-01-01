export const REMOVED_STORE_SLUGS: readonly string[] = [
  "as-mart-2oxy",
  "kherapati-phool-bhandar",
  "laxmi-supermart",
  "ramraja-super-mart",
  "aapna-kirana-store",
  "rimjhim-general-store",
  "modi-medical-store",
];

export const REMOVED_SHOP_SLUGS: readonly string[] = [
  ...REMOVED_STORE_SLUGS,
  "preeti-chat-bhandar",
  "bundeli-restaurant-niwari",
  "indiana-restaurant-niwari",
  "royal-fast-food-niwari",
  "shankar-mishthan-bhandar",
  "deepak-dhaba",
  "bhola-restaurant-niwari",
  "cafe-no-mads-niwari",
  "kaptan-mishthan-bhandar",
  "kaptan-dhaba",
  "niwari-bakery-house",
  "avadh-foods-niwari",
];

export function isRemovedShop(slug: string | null | undefined): boolean {
  return !!slug && REMOVED_SHOP_SLUGS.includes(slug);
}
