/**
 * Niwari Chopati evening street-food section. Orders accepted daily 3–7 PM IST.
 * Prices are typical local estimates; confirm them with the vendors before launch.
 *
 *   npx tsx prisma/seed-chopati-niwari.ts
 */
import { existsSync } from "fs";
import { join } from "path";
import { PrismaClient } from "@prisma/client";
import { CHOPATI_HOURS, CHOPATI_SLUG, type ChopatiCategory } from "../src/lib/chopati";

type Item = [ChopatiCategory, string, string, number, string?];

export const CHOPATI_MENU: Item[] = [
  ["kabab", "Veg Seekh Kabab", "वेज सीख कबाब", 60, "restaurants/veg-seekh"],
  ["kabab", "Paneer Kabab", "पनीर कबाब", 80, "restaurants/paneer-tikka"],
  ["kabab", "Hara Bhara Kabab", "हरा भरा कबाब", 60, "restaurants/hara-bhara"],

  ["paratha", "Aloo Paratha", "आलू पराठा", 40, "aloo-paratha"],
  ["paratha", "Paneer Paratha", "पनीर पराठा", 60, "paneer-paratha"],
  ["paratha", "Gobi Paratha", "गोभी पराठा", 45, "gobi-paratha"],

  ["rolls", "Veg Roll", "वेज रोल", 50, "restaurants/veg-roll"],
  ["rolls", "Paneer Roll", "पनीर रोल", 70, "paneer-roll"],
  ["rolls", "Aloo Tikka Roll", "आलू टिक्का रोल", 50, "restaurants/aloo-tikka-roll"],

  ["momos", "Steamed Veg Momos", "स्टीम्ड वेज मोमोज़", 50, "veg-momos"],
  ["momos", "Fried Veg Momos", "फ्राइड वेज मोमोज़", 60, "veg-momos"],
  ["momos", "Tandoori Paneer Momos", "तंदूरी पनीर मोमोज़", 80, "restaurants/tandoori-momos"],

  ["fingers", "Finger Chips", "फिंगर चिप्स", 40, "french-fries"],
  ["fingers", "Masala Finger Chips", "मसाला फिंगर चिप्स", 50, "french-fries"],
  ["fingers", "Crispy Veg Fingers", "क्रिस्पी वेज फिंगर्स", 60, "restaurants/veg-fingers"],
  ["fingers", "Veg Manchurian", "वेज मंचूरियन", 70, "gobi-manchurian"],

  ["fried-rice", "Veg Fried Rice", "वेज फ्राइड राइस", 70, "veg-fried-rice"],
  ["fried-rice", "Schezwan Fried Rice", "शेज़वान फ्राइड राइस", 80, "restaurants/schezwan-fried-rice"],
  ["fried-rice", "Veg Chowmein", "वेज चाउमीन", 60, "veg-chowmein"],

  ["dosa", "Plain Dosa", "प्लेन डोसा", 50, "restaurants/paper-dosa"],
  ["dosa", "Masala Dosa", "मसाला डोसा", 70, "masala-dosa"],
  ["dosa", "Paneer Dosa", "पनीर डोसा", 90, "masala-dosa"],

  ["chaat", "Pani Puri", "पानी पूरी", 30, "pani-puri"],
  ["chaat", "Aloo Tikki Chaat", "आलू टिक्की चाट", 50, "aloo-tikki"],
  ["chaat", "Samosa Chaat", "समोसा चाट", 40, "samosa"],
  ["chaat", "Masala Chai", "मसाला चाय", 15, "masala-chai"],
  ["chaat", "Nimbu Pani", "नींबू पानी", 20, "nimbu-pani"],
];

function imageUrl(stem?: string) {
  if (!stem) return null;
  for (const ext of ["jpg", "webp", "png"]) {
    if (existsSync(join(process.cwd(), "public", "images", "products", `${stem}.${ext}`))) {
      return `/images/products/${stem}.${ext}`;
    }
  }
  return null;
}

export async function seedChopati(db: PrismaClient) {
  const town = await db.town.findFirst({ where: { name: "Niwari" } });
  if (!town) throw new Error("Run npm run db:seed first (Niwari town missing)");
  const category = await db.category.findUnique({ where: { slug: "restaurant" } });
  if (!category) throw new Error("Missing restaurant category");
  const zone = await db.serviceZone.findFirst({ where: { townId: town.id, name: "Chhota Bazar & Main Market" } });

  await db.$transaction(async (tx) => {
    let shop = await tx.shop.findUnique({ where: { slug: CHOPATI_SLUG } });
    if (!shop) {
      const phone = "919000000060";
      const existingUser = await tx.user.findUnique({ where: { phone }, include: { vendorProfile: true } });
      if (existingUser && (existingUser.role !== "VENDOR" || existingUser.name !== "Niwari Chopati")) {
        throw new Error("Chopati demo vendor phone is already in use");
      }
      const user = existingUser ?? await tx.user.create({ data: { phone, role: "VENDOR", name: "Niwari Chopati" } });
      const vendor = await tx.vendorProfile.upsert({
        where: { userId: user.id },
        create: { userId: user.id, ownerName: "Niwari Chopati" },
        update: {},
      });
      shop = await tx.shop.create({
        data: {
          slug: CHOPATI_SLUG,
          name: "Niwari Chopati",
          nameHi: "निवाड़ी चौपाटी",
          type: "RESTAURANT",
          townId: town.id,
          zoneId: zone?.id ?? null,
          vendorId: vendor.id,
          description: "Evening street food from Niwari Chopati: kabab, paratha, rolls, momos, finger chips, fried rice, dosa and more. Orders daily from 3 PM to 7 PM.",
          descriptionHi: "निवाड़ी चौपाटी का शाम का स्ट्रीट फूड: कबाब, पराठा, रोल, मोमोज़, फिंगर चिप्स, फ्राइड राइस, डोसा और बहुत कुछ। रोज़ दोपहर 3 बजे से शाम 7 बजे तक ऑर्डर।",
          addressLine: "Chopati, Niwari, Madhya Pradesh 472442",
          landmark: "Niwari Chopati",
          lat: town.centerLat,
          lng: town.centerLng,
          imageUrl: "/images/shops/chaat-cover.jpg",
          status: "ACTIVE",
          ownerVerified: true,
          complianceVerified: true,
          isAcceptingOrders: true,
          featured: true,
          commissionBps: 1000,
          minOrderPaise: 9900,
          prepTimeMinutes: 15,
          deliveryRadiusKm: 5,
          openingHours: CHOPATI_HOURS,
          publicListingNote: "Niwari Chopati evening street food. Menu prices and map location are approximate.",
          categories: { create: [{ categoryId: category.id }] },
        },
      });
    } else {
      await tx.shop.update({ where: { id: shop.id }, data: { openingHours: CHOPATI_HOURS } });
    }

    for (const [i, [cat, name, nameHi, price, image]] of CHOPATI_MENU.entries()) {
      const existing = await tx.product.findFirst({ where: { shopId: shop.id, name } });
      if (existing) continue;
      await tx.product.create({
        data: {
          shopId: shop.id,
          name,
          nameHi,
          categoryId: category.id,
          imageUrl: imageUrl(image),
          tags: [`chopati:${cat}`, "chopati", "chaupati"],
          taxRateBps: 500,
          isVeg: true,
          active: true,
          description: "Niwari Chopati street food. Available daily from 3 PM to 7 PM.",
          descriptionHi: "निवाड़ी चौपाटी का स्ट्रीट फूड। रोज़ दोपहर 3 बजे से शाम 7 बजे तक उपलब्ध।",
          createdAt: new Date(Date.now() + i),
          variants: {
            create: [{
              label: name === "Masala Chai" ? "1 cup" : cat === "momos" ? "6 pcs" : cat === "paratha" || cat === "rolls" || cat === "dosa" ? "1 pc" : cat === "chaat" && (name === "Masala Chai" || name === "Nimbu Pani") ? "1 glass" : "1 plate",
              unit: "plate",
              pricePaise: price * 100,
              stock: 50,
              sortOrder: 0,
            }],
          },
        },
      });
    }
  }, { timeout: 30000 });
  console.log(`Niwari Chopati ready: ${CHOPATI_MENU.length} menu items · 3 PM–7 PM IST · /shops/${CHOPATI_SLUG}`);
}

if (process.argv[1]?.includes("seed-chopati-niwari")) {
  const db = new PrismaClient();
  (async () => {
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_TEST_PROVIDERS !== "true") {
      throw new Error("seed-chopati-niwari is disabled in production");
    }
    await seedChopati(db);
  })()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => db.$disconnect());
}
