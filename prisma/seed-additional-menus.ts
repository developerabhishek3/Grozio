/**
 * Dhanushdhari Restaurant, Chaap Darbar, Mohit Sweets, Jay Mahakal Fast Food,
 * and Bikaner Misthan Bhandar from the supplied PDF and shop photos.
 *
 *   npm run db:seed-additional-menus
 *   npx tsx prisma/seed-additional-menus.ts --shop=jay-mahakal-fast-food
 */
import { PrismaClient } from "@prisma/client";
import data from "./additional-menus.json";
import { MENU_SECTIONS } from "../src/lib/menu-sections";

type Item = {
  name: string;
  nameHi: string;
  section: string;
  cat: string;
  image: string | null;
  variants: { label: string; unit: string; price: number }[];
  active?: boolean;
  tax?: number;
  description?: string;
  descriptionHi?: string;
};

const menus = data as Record<string, Item[]>;

export async function seedAdditionalMenus(db: PrismaClient, onlySlug?: string) {
  await db.$transaction(async (tx) => {
    const town = await tx.town.findFirst({ where: { name: "Niwari" } });
    if (!town) throw new Error("Niwari town missing");
    const cats = Object.fromEntries((await tx.category.findMany({ where: { active: true } })).map((c) => [c.slug, c.id]));
    const zone = await tx.serviceZone.findFirst({ where: { townId: town.id, name: "Chhota Bazar & Main Market", active: true } });
    const hours = Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, [["08:00", "23:00"]]]));

    const restaurants = [
      {
        slug: "dhanushdhari-restaurant",
        name: "Dhanushdhari Restaurant",
        nameHi: "धनुषधारी रेस्टोरेंट",
        description: "Vegetarian Indian main courses, thalis, South Indian dishes, Chinese food, pizza, burgers and more.",
        descriptionHi: "शाकाहारी भारतीय व्यंजन, थाली, दक्षिण भारतीय और चाइनीज़ भोजन, पिज़्ज़ा, बर्गर और बहुत कुछ।",
        addressLine: "Niwari, Madhya Pradesh 472442",
        landmark: null,
        contactPhone: null,
        imageUrl: "/images/shops/restaurant-cover.jpg",
        publicListingNote: "Dhanushdhari Restaurant menu from the supplied PDF. Address and map location need confirmation. Some prices are provisional.",
      },
      {
        slug: "chaap-darbar",
        name: "Chaap Darbar",
        nameHi: "चाप दरबार",
        description: "100% vegetarian chaap, paneer tikka, rolls, momos, rotis, patties and Maggi.",
        descriptionHi: "100% शाकाहारी चाप, पनीर टिक्का, रोल्स, मोमोज़, रोटी, पैटीज़ और मैगी।",
        addressLine: "Near Ambedkar Chauraha, Station Road, Niwari, Madhya Pradesh 472442",
        landmark: "Ambedkar Chauraha, Station Road",
        contactPhone: "919993085374",
        imageUrl: "/images/shops/chaat-cover.jpg",
        publicListingNote: "Chaap Darbar menu from the supplied photo. Map location is approximate.",
      },
      {
        slug: "mohit-sweets",
        name: "Mohit Sweets",
        nameHi: "मोहित स्वीट्स",
        description: "Fresh vegetarian ladoos, barfi, peda, halwa and cakes from ₹150 to ₹1,000.",
        descriptionHi: "ताज़े शाकाहारी लड्डू, बर्फी, पेड़ा, हलवा और ₹150 से ₹1,000 तक के केक।",
        addressLine: "Niwari, Madhya Pradesh 472442",
        landmark: null,
        contactPhone: null,
        imageUrl: "/images/shops/mohit-sweets.webp",
        publicListingNote: "Mohit Sweets from the supplied shop photo. Address and map location need confirmation. Cake selection and intermediate cake prices are suggested.",
      },
      {
        slug: "jay-mahakal-fast-food",
        name: "Jay Mahakal Fast Food",
        nameHi: "जय महाकाल फास्ट फूड",
        description: "Vegetarian pizza, sandwiches and burgers from Jay Mahakal Fast Food at Niwari Chopati.",
        descriptionHi: "निवाड़ी चौपाटी पर जय महाकाल फास्ट फूड के शाकाहारी पिज़्ज़ा, सैंडविच और बर्गर।",
        addressLine: "Chopati, Niwari, Madhya Pradesh 472442",
        landmark: "Niwari Chopati",
        contactPhone: null,
        imageUrl: "/images/shops/jay-mahakal-fast-food.webp",
        publicListingNote: "Jay Mahakal Fast Food menu from the supplied board. Chopati location and opening hours need confirmation. Board items printed as मेज are listed as veg.",
      },
    ];

    for (const r of restaurants) {
      if (onlySlug && r.slug !== onlySlug) continue;
      const isSweets = r.slug === "mohit-sweets";
      const shopCategories = isSweets ? ["sweets", "bakery"] : ["restaurant"];
      for (const c of shopCategories) {
        if (!cats[c]) throw new Error(`Missing ${c} category`);
      }
      await tx.shop.upsert({
        where: { slug: r.slug },
        create: {
          ...r,
          type: isSweets ? "SWEETS" : "RESTAURANT",
          townId: town.id,
          zoneId: zone?.id ?? null,
          lat: town.centerLat,
          lng: town.centerLng,
          status: "ACTIVE",
          ownerVerified: true,
          complianceVerified: true,
          isAcceptingOrders: true,
          featured: true,
          commissionBps: 1000,
          minOrderPaise: 9900,
          prepTimeMinutes: 25,
          deliveryRadiusKm: 5,
          openingHours: hours,
          categories: { create: shopCategories.map((c) => ({ categoryId: cats[c]! })) },
        },
        update: r,
      });
    }

    if (!onlySlug || onlySlug === "bikaner-misthan-bhandar") {
      const bikaner = await tx.shop.findUnique({ where: { slug: "bikaner-misthan-bhandar" } });
      if (!bikaner) throw new Error("Bikaner Misthan Bhandar missing");
      await tx.shop.update({
        where: { id: bikaner.id },
        data: {
          imageUrl: "/images/shops/bikaner-misthan-bhandar-actual.webp",
          publicListingNote: "Bikaner Misthan Bhandar — updated from shop photos. Weight-based prices are listed per kg; confirm units with the shop.",
        },
      });
    }

    for (const [slug, items] of Object.entries(menus)) {
      if (onlySlug && slug !== onlySlug) continue;
      const shop = await tx.shop.findUniqueOrThrow({ where: { slug } });
      const base = Date.now() - items.length;
      for (const [i, d] of items.entries()) {
        const categoryId = cats[d.cat];
        if (!categoryId) throw new Error(`Missing category ${d.cat}`);
        const section = MENU_SECTIONS[slug]?.find((s) => s.id === d.section);
        const values = {
          categoryId,
          nameHi: d.nameHi,
          imageUrl: d.image,
          isVeg: true,
          taxRateBps: d.tax ?? 500,
          active: d.active ?? true,
          adminDisabled: false,
          tags: [`menu:${d.section}`],
          description: d.description ?? section?.en ?? null,
          descriptionHi: d.descriptionHi ?? section?.hi ?? null,
        };
        const existing = await tx.product.findFirst({ where: { shopId: shop.id, name: d.name } });
        const product = existing
          ? await tx.product.update({ where: { id: existing.id }, data: values })
          : await tx.product.create({ data: { shopId: shop.id, name: d.name, createdAt: new Date(base + i), ...values } });

        for (const [j, v] of d.variants.entries()) {
          const old = await tx.productVariant.findFirst({ where: { productId: product.id, label: v.label } });
          const variant = { unit: v.unit, pricePaise: Math.round(v.price * 100), mrpPaise: null, sortOrder: j, active: true };
          if (old) {
            await tx.productVariant.update({ where: { id: old.id }, data: { ...variant, stock: old.stock > 0 ? old.stock : 50 } });
          } else {
            await tx.productVariant.create({ data: { productId: product.id, label: v.label, stock: 50, ...variant } });
          }
        }
        await tx.productVariant.updateMany({
          where: { productId: product.id, label: { notIn: d.variants.map((v) => v.label) } },
          data: { active: false },
        });
      }

      if (slug === "bikaner-misthan-bhandar") {
        // Replaced by the specific varieties shown in the shop photos.
        await tx.product.updateMany({
          where: { shopId: shop.id, name: { in: ["Kalakand (Bikaner)", "Peda (Bikaner)", "Rasgulla (Bikaner)"] } },
          data: { active: false },
        });
      } else {
        await tx.product.updateMany({
          where: { shopId: shop.id, name: { notIn: items.map((d) => d.name) } },
          data: { active: false },
        });
      }
      console.log(`${shop.name}: ${items.filter((d) => d.active !== false).length} updated items · /shops/${slug}`);
    }
  }, { timeout: 120000 });
}

if (process.argv[1]?.includes("seed-additional-menus")) {
  const db = new PrismaClient();
  (async () => {
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_TEST_PROVIDERS !== "true") {
      throw new Error("seed-additional-menus is disabled in production");
    }
    const onlySlug = process.argv.find((arg) => arg.startsWith("--shop="))?.slice("--shop=".length);
    if (onlySlug && !menus[onlySlug]) throw new Error(`Unknown shop ${onlySlug}`);
    await seedAdditionalMenus(db, onlySlug);
  })()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => db.$disconnect());
}
