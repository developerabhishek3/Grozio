/**
 * Niwari Chopati evening street-food section. Orders accepted daily 3–8 PM IST.
 *
 *   npx tsx prisma/seed-chopati-niwari.ts
 */
import { existsSync } from "fs";
import { join } from "path";
import { PrismaClient } from "@prisma/client";
import { CHOPATI_HOURS, CHOPATI_SLUG, type ChopatiCategory } from "../src/lib/chopati";

type MenuVariant = { label: string; unit: string; price: number };
type MenuItem = {
  sections: ChopatiCategory[];
  name: string;
  nameHi: string;
  image?: string;
  variants: MenuVariant[];
  aliases?: string[];
};

const SHOP_DESCRIPTION = "Evening street food from Niwari Chopati: pani puri, momos, chowmein, french fries and dosa. Orders daily from 3 PM to 8 PM.";
const SHOP_DESCRIPTION_HI = "निवाड़ी चौपाटी का शाम का स्ट्रीट फूड: पानी पूरी, मोमोज़, चाउमीन, फ्रेंच फ्राइज़ और डोसा। रोज़ दोपहर 3 बजे से शाम 8 बजे तक ऑर्डर।";

export const CHOPATI_MENU: MenuItem[] = [
  { sections: ["chaat"], name: "Pani Puri", nameHi: "पानी पूरी", image: "pani-puri", variants: [{ label: "1 plate", unit: "plate", price: 30 }] },
  {
    sections: ["momos"],
    name: "Steamed Momos",
    nameHi: "स्टीम्ड मोमोज़",
    image: "veg-momos",
    variants: [{ label: "4 pcs", unit: "plate", price: 10 }],
    aliases: ["Momos", "Steamed Veg Momos"],
  },
  {
    sections: ["momos"],
    name: "Fried Momos",
    nameHi: "फ्राइड मोमोज़",
    image: "veg-momos",
    variants: [{ label: "4 pcs", unit: "plate", price: 10 }],
    aliases: ["Fried Veg Momos"],
  },
  {
    sections: ["fried-rice"],
    name: "Chowmein",
    nameHi: "चाउमीन",
    image: "veg-chowmein",
    variants: [
      { label: "Half", unit: "plate", price: 20 },
      { label: "Full", unit: "plate", price: 40 },
    ],
  },
  { sections: ["fingers"], name: "French Fries", nameHi: "फ्रेंच फ्राइज़", image: "french-fries", variants: [{ label: "1 plate", unit: "plate", price: 20 }] },
  { sections: ["dosa"], name: "Sada Masala Dosa", nameHi: "सादा मसाला डोसा", image: "masala-dosa", variants: [{ label: "1 pc", unit: "plate", price: 40 }] },
  { sections: ["dosa"], name: "Paneer Dosa", nameHi: "पनीर डोसा", image: "masala-dosa", variants: [{ label: "1 pc", unit: "plate", price: 50 }] },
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

function chopatiTags(sections: ChopatiCategory[]) {
  return [...sections.map((s) => `chopati:${s}`), "chopati", "chaupati"];
}

export async function seedChopati(db: PrismaClient) {
  const town = await db.town.findFirst({ where: { name: "Niwari" } });
  if (!town) throw new Error("Run npm run db:seed first (Niwari town missing)");
  const category = await db.category.findUnique({ where: { slug: "restaurant" } });
  if (!category) throw new Error("Missing restaurant category");
  const zone = await db.serviceZone.findFirst({ where: { townId: town.id, name: "Chhota Bazar & Main Market" } });
  const keepNames = CHOPATI_MENU.map((item) => item.name);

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
          description: SHOP_DESCRIPTION,
          descriptionHi: SHOP_DESCRIPTION_HI,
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
      await tx.shop.update({
        where: { id: shop.id },
        data: { openingHours: CHOPATI_HOURS, description: SHOP_DESCRIPTION, descriptionHi: SHOP_DESCRIPTION_HI },
      });
    }

    await tx.product.updateMany({
      where: { shopId: shop.id, name: { notIn: keepNames } },
      data: { active: false },
    });

    for (const [i, item] of CHOPATI_MENU.entries()) {
      const names = [item.name, ...(item.aliases ?? [])];
      const existing = await tx.product.findFirst({
        where: { shopId: shop.id, name: { in: names } },
        orderBy: { createdAt: "asc" },
        include: { variants: { orderBy: { sortOrder: "asc" } } },
      });
      const tags = chopatiTags(item.sections);
      const product = existing
        ? await tx.product.update({
            where: { id: existing.id },
            data: {
              name: item.name,
              nameHi: item.nameHi,
              imageUrl: imageUrl(item.image) ?? existing.imageUrl,
              tags,
              isVeg: item.sections.includes("momos") ? true : existing.isVeg ?? true,
              active: true,
              adminDisabled: false,
              description: "Niwari Chopati street food. Available daily from 3 PM to 8 PM.",
              descriptionHi: "निवाड़ी चौपाटी का स्ट्रीट फूड। रोज़ दोपहर 3 बजे से शाम 8 बजे तक उपलब्ध।",
              createdAt: new Date(Date.UTC(2026, 11, 1, 0, 0, i)),
            },
            include: { variants: { orderBy: { sortOrder: "asc" } } },
          })
        : await tx.product.create({
            data: {
              shopId: shop.id,
              name: item.name,
              nameHi: item.nameHi,
              categoryId: category.id,
              imageUrl: imageUrl(item.image),
              tags,
              taxRateBps: 500,
              isVeg: true,
              active: true,
              description: "Niwari Chopati street food. Available daily from 3 PM to 8 PM.",
              descriptionHi: "निवाड़ी चौपाटी का स्ट्रीट फूड। रोज़ दोपहर 3 बजे से शाम 8 बजे तक उपलब्ध।",
              createdAt: new Date(Date.UTC(2026, 11, 1, 0, 0, i)),
            },
            include: { variants: true },
          });

      const keepLabels = item.variants.map((variant) => variant.label);
      await tx.productVariant.updateMany({
        where: { productId: product.id, label: { notIn: keepLabels } },
        data: { active: false },
      });

      for (const [j, variant] of item.variants.entries()) {
        const current = product.variants.find((row) => row.label === variant.label);
        if (current) {
          await tx.productVariant.update({
            where: { id: current.id },
            data: {
              unit: variant.unit,
              pricePaise: variant.price * 100,
              active: true,
              sortOrder: j,
              stock: current.stock > 0 ? current.stock : 50,
            },
          });
        } else {
          await tx.productVariant.create({
            data: {
              productId: product.id,
              label: variant.label,
              unit: variant.unit,
              pricePaise: variant.price * 100,
              stock: 50,
              sortOrder: j,
            },
          });
        }
      }
    }
  }, { timeout: 30000 });
  console.log(`Niwari Chopati ready: ${CHOPATI_MENU.length} menu items · 3 PM–8 PM IST · /shops/${CHOPATI_SLUG}`);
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