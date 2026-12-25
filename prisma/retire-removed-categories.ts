/**
 * Removes grocery aisles the store no longer sells:
 * Tea/Coffee/Drinks, Personal Care, Cleaning & Household, Stationery, Health & Wellness.
 *
 * Food-kitchen drinks (chai, coffee, lassi on restaurants/sweets/bakery) move to
 * Hot Snacks & Food so menus stay intact. Order history is kept; products are
 * deactivated rather than deleted.
 *
 * Safe to re-run.
 *
 *   npx tsx prisma/retire-removed-categories.ts
 */
import { PrismaClient, type ShopType } from "@prisma/client";

export const RETIRED_CATEGORY_SLUGS = ["beverages", "personal-care", "household", "stationery", "pharmacy-otc"] as const;

const FOOD_SHOP_TYPES: ShopType[] = ["RESTAURANT", "SWEETS", "BAKERY"];

export async function retireRemovedCategories(client?: PrismaClient) {
  const db = client ?? new PrismaClient();
  const owned = !client;
  try {
    await retireWith(db);
  } finally {
    if (owned) await db.$disconnect();
  }
}

async function retireWith(client: PrismaClient) {
  const retired = await client.category.findMany({
    where: { slug: { in: [...RETIRED_CATEGORY_SLUGS] } },
    select: { id: true, slug: true },
  });
  if (!retired.length) {
    console.log("No retired categories found.");
    return;
  }
  const retiredIds = retired.map((c) => c.id);
  const beverages = retired.find((c) => c.slug === "beverages");
  const restaurant = await client.category.findUnique({ where: { slug: "restaurant" } });

  let movedDrinks = 0;
  if (beverages && restaurant) {
    const foodShops = await client.shop.findMany({
      where: { type: { in: FOOD_SHOP_TYPES } },
      select: { id: true },
    });
    const moved = await client.product.updateMany({
      where: { categoryId: beverages.id, shopId: { in: foodShops.map((s) => s.id) } },
      data: { categoryId: restaurant.id, active: true, adminDisabled: false },
    });
    movedDrinks = moved.count;
    for (const shop of foodShops) {
      await client.shopCategory.upsert({
        where: { shopId_categoryId: { shopId: shop.id, categoryId: restaurant.id } },
        create: { shopId: shop.id, categoryId: restaurant.id },
        update: {},
      });
    }
  }

  const deactivated = await client.product.updateMany({
    where: { categoryId: { in: retiredIds } },
    data: { active: false, adminDisabled: true },
  });

  const retiredProducts = await client.product.findMany({
    where: { categoryId: { in: retiredIds } },
    select: { variants: { select: { id: true } } },
  });
  const variantIds = retiredProducts.flatMap((p) => p.variants.map((v) => v.id));
  const carts = variantIds.length
    ? await client.cartItem.deleteMany({ where: { variantId: { in: variantIds } } })
    : { count: 0 };

  await client.coupon.updateMany({
    where: { categoryId: { in: retiredIds } },
    data: { active: false, categoryId: null },
  });

  const unlinked = await client.shopCategory.deleteMany({ where: { categoryId: { in: retiredIds } } });
  await client.category.updateMany({ where: { id: { in: retiredIds } }, data: { active: false } });

  console.log(
    `Retired categories ${RETIRED_CATEGORY_SLUGS.join(", ")}: moved ${movedDrinks} food drinks, deactivated ${deactivated.count} products, removed ${carts.count} cart lines, unlinked ${unlinked.count} shop links.`,
  );
}

const isDirect = process.argv[1]?.includes("retire-removed-categories");
if (isDirect) {
  retireRemovedCategories().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
