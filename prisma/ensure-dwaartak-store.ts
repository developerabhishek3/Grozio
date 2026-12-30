/**
 * Ensures a platform-owned "DwaarTak Fresh" shop exists for own-stock selling
 * (fruits, vegetables, milk/dairy). Also attaches any ACTIVE/LEAD shop with no
 * vendorId to the DwaarTak vendor so orders can be accepted from /vendor.
 *
 * Safe to re-run (idempotent). Works on staging/production.
 *
 *   npx tsx prisma/ensure-dwaartak-store.ts
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { normalizeIndianMobile } from "../src/lib/phone";

const db = new PrismaClient();

const PLATFORM_PHONE = normalizeIndianMobile(process.env.PLATFORM_VENDOR_PHONE ?? "9000009900")!;
const SHOP_SLUG = "dwaartak-fresh";

type P = {
  name: string;
  nameHi: string;
  cat: string;
  brand?: string;
  tags?: string[];
  tax?: number;
  veg?: boolean;
  image?: string;
  variants: [string, string, number, number | null, number][];
};

const PRODUCE: P[] = [
  { name: "Potato", nameHi: "आलू", cat: "vegetables", tags: ["aloo", "aalu"], image: "potato", variants: [["1 kg", "kg", 3000, null, 80]] },
  { name: "Onion", nameHi: "प्याज़", cat: "vegetables", tags: ["pyaz"], image: "onion", variants: [["1 kg", "kg", 6000, null, 80]] },
  { name: "Tomato", nameHi: "टमाटर", cat: "vegetables", tags: ["tamatar"], image: "tomato", variants: [["1 kg", "kg", 4000, null, 60]] },
  { name: "Ginger", nameHi: "अदरक", cat: "vegetables", tags: ["adrak"], image: "ginger", variants: [["250 g", "g", 3500, null, 40]] },
  { name: "Garlic", nameHi: "लहसुन", cat: "vegetables", tags: ["lahsun"], image: "garlic", variants: [["250 g", "g", 4500, null, 40]] },
  { name: "Green Chilli", nameHi: "हरी मिर्च", cat: "vegetables", tags: ["mirch", "hari mirch"], image: "green-chilli", variants: [["1 kg", "kg", 10000, null, 40]] },
  { name: "Lemon", nameHi: "नींबू", cat: "vegetables", tags: ["nimbu"], image: "lemon", variants: [["250 g", "g", 3000, null, 40]] },
  { name: "Coriander Leaves", nameHi: "धनिया पत्ता", cat: "vegetables", tags: ["dhania", "dhaniya"], image: "coriander-leaves", variants: [["1 kg", "kg", 6000, null, 40]] },
  { name: "Spinach", nameHi: "पालक", cat: "vegetables", tags: ["palak"], image: "palak", variants: [["1 kg", "kg", 4000, null, 40]] },
  { name: "Okra (Bhindi)", nameHi: "भिंडी", cat: "vegetables", tags: ["bhindi", "lady finger"], image: "bhindi", variants: [["1 kg", "kg", 10000, null, 40]] },
  { name: "Brinjal", nameHi: "बैंगन", cat: "vegetables", tags: ["baingan", "baigan"], image: "brinjal", variants: [["1 kg", "kg", 6000, null, 40]] },
  { name: "Bottle Gourd", nameHi: "लौकी", cat: "vegetables", tags: ["lauki"], image: "lauki", variants: [["1 kg", "kg", 6000, null, 30]] },
  { name: "Capsicum", nameHi: "शिमला मिर्च", cat: "vegetables", tags: ["shimla mirch"], image: "capsicum", variants: [["1 kg", "kg", 6000, null, 35]] },
  { name: "Carrot", nameHi: "गाजर", cat: "vegetables", tags: ["gajar"], image: "carrot", variants: [["1 kg", "kg", 6000, null, 40]] },
  { name: "Cauliflower", nameHi: "फूलगोभी", cat: "vegetables", tags: ["phool gobhi"], image: "cauliflower", variants: [["1 kg", "kg", 5000, null, 30]] },
  { name: "Cabbage", nameHi: "पत्ता गोभी", cat: "vegetables", tags: ["patta gobhi"], image: "cabbage", variants: [["1 kg", "kg", 5000, null, 30]] },
  { name: "Cucumber", nameHi: "खीरा", cat: "vegetables", tags: ["kheera", "khira"], image: "cucumber", variants: [["1 kg", "kg", 5000, null, 30]] },
  { name: "Bitter Gourd", nameHi: "करेला", cat: "vegetables", tags: ["karela"], image: "karela", variants: [["1 kg", "kg", 10000, null, 30]] },
  { name: "Radish", nameHi: "मूली", cat: "vegetables", tags: ["mooli"], image: "mooli", variants: [["5 pieces", "pcs", 2000, null, 30]] },
  { name: "Green Peas", nameHi: "मटर", cat: "vegetables", tags: ["matar"], image: "matar", variants: [["1 kg", "kg", 4000, null, 30]] },
  { name: "Beetroot", nameHi: "चुकंदर", cat: "vegetables", tags: ["chukandar"], image: "beetroot", variants: [["1 kg", "kg", 7000, null, 25]] },
  { name: "Banana", nameHi: "केला", cat: "fruits", tags: ["kela"], image: "banana", variants: [["1 kg", "kg", 5000, null, 30]] },
  { name: "Apple", nameHi: "सेब", cat: "fruits", tags: ["seb"], image: "apple", variants: [["1 kg", "kg", 14000, null, 20]] },
  { name: "Orange", nameHi: "संतरा", cat: "fruits", tags: ["santra"], image: "orange", variants: [["1 kg", "kg", 8000, null, 25]] },
  { name: "Pomegranate", nameHi: "अनार", cat: "fruits", tags: ["anaar", "anar"], image: "anaar", variants: [["1 kg", "kg", 13000, null, 20]] },
  { name: "Guava", nameHi: "अमरूद", cat: "fruits", tags: ["amrud", "amrood"], image: "guava", variants: [["1 kg", "kg", 5000, null, 25]] },
  { name: "Papaya", nameHi: "पपीता", cat: "fruits", tags: ["papeeta", "papita"], image: "papaya", variants: [["1 kg", "kg", 6000, null, 20]] },
  { name: "Coconut", nameHi: "नारियल", cat: "fruits", tags: ["nariyal"], image: "coconut", variants: [["1 pc", "pc", 4500, null, 25]] },
];

const DAIRY: P[] = [
  { name: "Toned Milk", nameHi: "टोंड दूध", cat: "dairy-bread", brand: "Amul", tags: ["doodh", "milk"], image: "amul-milk", variants: [["500 ml", "ml", 2800, 2800, 60]] },
  { name: "Curd", nameHi: "दही", cat: "dairy-bread", brand: "Amul", tags: ["dahi"], image: "curd", variants: [["400 g", "g", 3500, 3500, 40]] },
  { name: "Paneer", nameHi: "पनीर", cat: "dairy-bread", brand: "Amul", tags: ["paneer"], image: "paneer", variants: [["200 g", "g", 8500, 9000, 30]] },
  { name: "Butter", nameHi: "मक्खन", cat: "dairy-bread", brand: "Amul", tags: ["makkhan"], tax: 1200, image: "butter", variants: [["100 g", "g", 5800, 6200, 30]] },
  { name: "Bread", nameHi: "ब्रेड", cat: "dairy-bread", brand: "Britannia", tags: ["bread"], image: "bread", variants: [["400 g", "g", 4500, 4500, 30]] },
  { name: "Eggs", nameHi: "अंडे", cat: "dairy-bread", tags: ["anda"], image: "eggs", variants: [["6 pcs", "pcs", 4200, 4500, 40], ["12 pcs", "pcs", 8000, 8800, 25]] },
  { name: "Cheese Cubes", nameHi: "चीज़", cat: "dairy-bread", brand: "Amul", tags: ["cheese"], tax: 1200, image: "cheese-cubes", variants: [["200 g", "g", 12000, 13000, 15]] },
  { name: "Fresh Cream", nameHi: "फ्रेश क्रीम", cat: "dairy-bread", brand: "Amul", tags: ["cream"], tax: 1200, image: "full-cream-milk", variants: [["200 ml", "ml", 6500, 7000, 20]] },
];

function imageUrl(stem?: string) {
  if (!stem) return undefined;
  const root = join(process.cwd(), "public", "images", "products");
  for (const ext of ["webp", "jpg", "png"]) {
    if (existsSync(join(root, `${stem}.${ext}`))) return `/images/products/${stem}.${ext}`;
  }
  return undefined;
}

async function upsertProduct(shopId: string, cats: Record<string, string>, p: P) {
  const categoryId = cats[p.cat];
  if (!categoryId) throw new Error(`Missing category ${p.cat}`);
  const existing = await db.product.findFirst({ where: { shopId, name: p.name } });
  const img = imageUrl(p.image);
  const data = {
    name: p.name,
    nameHi: p.nameHi,
    categoryId,
    brand: p.brand ?? null,
    tags: p.tags ?? [],
    taxRateBps: (p.tax ?? 0) * 100,
    isVeg: p.veg ?? true,
    active: true,
    adminDisabled: false,
    description: "DwaarTak own stock — platform-managed catalogue.",
    descriptionHi: "द्वार तक का अपना स्टॉक — प्लेटफ़ॉर्म द्वारा प्रबंधित।",
    ...(img ? { imageUrl: img } : {}),
  };
  let productId = existing?.id;
  if (existing) {
    await db.product.update({ where: { id: existing.id }, data });
  } else {
    productId = (await db.product.create({ data: { ...data, shopId } })).id;
  }
  for (const [i, [label, unit, price, mrp, stock]] of p.variants.entries()) {
    const v = await db.productVariant.findFirst({ where: { productId: productId!, label } });
    if (v) {
      await db.productVariant.update({
        where: { id: v.id },
        data: { unit, pricePaise: price, mrpPaise: mrp, stock, active: true, sortOrder: i },
      });
    } else {
      await db.productVariant.create({
        data: { productId: productId!, label, unit, pricePaise: price, mrpPaise: mrp, stock, sortOrder: i },
      });
    }
  }
  if (p.cat === "vegetables" || p.cat === "fruits") {
    await db.productVariant.updateMany({
      where: { productId: productId!, label: { notIn: p.variants.map(([label]) => label) }, active: true },
      data: { active: false },
    });
  }
}

async function main() {
  const town =
    (await db.town.findFirst({ where: { name: "Niwari" } })) ??
    (await db.town.create({
      data: {
        name: "Niwari",
        nameHi: "निवाड़ी",
        district: "Niwari",
        state: "Madhya Pradesh",
        pinCodes: ["472442"],
        centerLat: 25.3505,
        centerLng: 78.8005,
      },
    }));

  const cats: Record<string, string> = {};
  for (const slug of ["vegetables", "fruits", "dairy-bread", "grocery-staples", "pulses", "oil-masala", "snacks", "kitchen-essentials"]) {
    const c = await db.category.findUnique({ where: { slug } });
    if (c) cats[slug] = c.id;
  }
  if (!cats["vegetables"] || !cats["fruits"] || !cats["dairy-bread"]) {
    throw new Error("Required categories missing — run db:seed first");
  }

  const user = await db.user.upsert({
    where: { phone: PLATFORM_PHONE },
    create: { phone: PLATFORM_PHONE, role: "VENDOR", name: "DwaarTak Store" },
    update: { role: "VENDOR", name: "DwaarTak Store", status: "ACTIVE" },
  });

  const vendor =
    (await db.vendorProfile.findUnique({ where: { userId: user.id } })) ??
    (await db.vendorProfile.create({
      data: { userId: user.id, ownerName: "DwaarTak", bankVerified: true },
    }));

  // Own-stock hub: open 24×7 (isOpenAt treats 00:00–24:00 as always open).
  const hours = {
    mon: [["00:00", "24:00"]],
    tue: [["00:00", "24:00"]],
    wed: [["00:00", "24:00"]],
    thu: [["00:00", "24:00"]],
    fri: [["00:00", "24:00"]],
    sat: [["00:00", "24:00"]],
    sun: [["00:00", "24:00"]],
  };

  let shop = await db.shop.findUnique({ where: { slug: SHOP_SLUG } });
  if (!shop) {
    shop = await db.shop.create({
      data: {
        slug: SHOP_SLUG,
        name: "DwaarTak Fresh",
        nameHi: "द्वार तक फ्रेश",
        type: "FRUITS_VEGETABLES",
        townId: town.id,
        vendorId: vendor.id,
        description: "Groceries, fruits, vegetables, dairy and daily essentials — sold and delivered by DwaarTak.",
        descriptionHi: "किराना, फल, सब्ज़ियाँ, डेयरी और रोज़मर्रा का सामान — द्वार तक से सीधे आपके घर।",
        addressLine: "DwaarTak hub, Niwari, MP 472442",
        landmark: "Platform warehouse",
        lat: town.centerLat,
        lng: town.centerLng,
        contactPhone: PLATFORM_PHONE,
        publicListingNote: "Platform-owned shop (DwaarTak own stock).",
        status: "ACTIVE",
        ownerVerified: true,
        complianceVerified: true,
        commissionBps: 0,
        minOrderPaise: 4900,
        deliveryRadiusKm: 20,
        isAcceptingOrders: true,
        featured: true,
        openingHours: hours,
        imageUrl: existsSync(join(process.cwd(), "public/images/shops/avadh.jpg")) ? "/images/shops/avadh.jpg" : null,
        categories: {
          create: [
            { categoryId: cats["vegetables"] },
            { categoryId: cats["fruits"] },
            { categoryId: cats["dairy-bread"] },
            ...(cats["grocery-staples"] ? [{ categoryId: cats["grocery-staples"] }] : []),
            ...(cats["pulses"] ? [{ categoryId: cats["pulses"] }] : []),
            ...(cats["oil-masala"] ? [{ categoryId: cats["oil-masala"] }] : []),
            ...(cats["snacks"] ? [{ categoryId: cats["snacks"] }] : []),
            ...(cats["kitchen-essentials"] ? [{ categoryId: cats["kitchen-essentials"] }] : []),
          ],
        },
      },
    });
    console.log(`Created shop ${SHOP_SLUG}`);
  } else {
    shop = await db.shop.update({
      where: { id: shop.id },
      data: {
        vendorId: vendor.id,
        status: "ACTIVE",
        ownerVerified: true,
        complianceVerified: true,
        isAcceptingOrders: true,
        featured: true,
        commissionBps: 0,
        deliveryRadiusKm: 20,
        openingHours: hours,
        name: "DwaarTak Fresh",
        nameHi: "द्वार तक फ्रेश",
        type: "FRUITS_VEGETABLES",
        description: "Groceries, fruits, vegetables, dairy and daily essentials — sold and delivered by DwaarTak.",
        descriptionHi: "किराना, फल, सब्ज़ियाँ, डेयरी और रोज़मर्रा का सामान — द्वार तक से सीधे आपके घर।",
        publicListingNote: "Platform-owned shop (DwaarTak own stock).",
      },
    });
    for (const slug of ["vegetables", "fruits", "dairy-bread", "grocery-staples", "pulses", "oil-masala", "snacks", "kitchen-essentials"]) {
      if (!cats[slug]) continue;
      await db.shopCategory.upsert({
        where: { shopId_categoryId: { shopId: shop.id, categoryId: cats[slug] } },
        create: { shopId: shop.id, categoryId: cats[slug] },
        update: {},
      });
    }
    console.log(`Updated shop ${SHOP_SLUG}`);
  }

  let n = 0;
  for (const p of [...PRODUCE, ...DAIRY]) {
    await upsertProduct(shop.id, cats, p);
    n++;
  }
  console.log(`Upserted ${n} own-stock products on DwaarTak Fresh`);

  // Partner kirana must not sell fruits/veg/dairy — those are DwaarTak own stock only.
  // Do NOT include grocery-staples here (atta/rice stay with partner shops).
  const exclusiveCatIds = ["vegetables", "fruits", "dairy-bread"].map((s) => cats[s]).filter(Boolean);
  const deactivated = await db.product.updateMany({
    where: {
      shopId: { not: shop.id },
      categoryId: { in: exclusiveCatIds },
      OR: [{ active: true }, { adminDisabled: false }],
    },
    data: { active: false, adminDisabled: true },
  });
  console.log(`Deactivated ${deactivated.count} partner product(s) in own-stock categories`);

  // Drop partner shop↔category links for exclusive cats so they don't appear as sellers.
  const unlinked = await db.shopCategory.deleteMany({
    where: { shopId: { not: shop.id }, categoryId: { in: exclusiveCatIds } },
  });
  console.log(`Removed ${unlinked.count} partner shop-category link(s) for own-stock cats`);

  // Any shop without a vendor → DwaarTak operates it (so accept/prepare works).
  const orphaned = await db.shop.updateMany({
    where: { vendorId: null },
    data: { vendorId: vendor.id },
  });
  console.log(`Attached ${orphaned.count} shop(s) with no vendor to DwaarTak`);

  console.log(`\nDwaarTak vendor login phone: ${PLATFORM_PHONE.replace(/^91/, "")}`);
  console.log(`Shop page: /shops/${SHOP_SLUG}`);
  console.log(`Vendor portal: /vendor (login as that phone)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
