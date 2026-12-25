/**
 * Seeds / activates Bikaner Misthan Bhandar (Niwari Road, Siddha Toriya) with an
 * illustrative sweets · namkeen · bakery · dairy catalogue based on public listings.
 *
 * Public notes: Rajasthani-family mithai shop; all-veg; cakes, pastries, chocolates,
 * ice cream & namkeen. Plus code 8RV3+XFC. Prices illustrative — verify with owner.
 *
 * Usage: npx tsx prisma/seed-bikaner-niwari.ts
 */
import { existsSync } from "fs";
import { join } from "path";
import { PrismaClient } from "@prisma/client";

if (process.env.NODE_ENV === "production" && process.env.ALLOW_TEST_PROVIDERS !== "true") {
  console.error("seed-bikaner-niwari is disabled in production (set ALLOW_TEST_PROVIDERS=true for staging)");
  process.exit(1);
}

const db = new PrismaClient();

const HOURS = {
  mon: [["06:30", "22:00"]],
  tue: [["07:00", "22:00"]],
  wed: [["07:00", "22:00"]],
  thu: [["07:00", "22:00"]],
  fri: [["07:00", "22:00"]],
  sat: [["06:30", "22:00"]],
  sun: [["07:00", "22:00"]],
};

type Item = {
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

const SLUG = "bikaner-misthan-bhandar";

/** Illustrative Bikaner / Rajasthani mithai-shop range for Niwari. */
const MENU: Item[] = [
  // —— Signature Rajasthani ——
  { name: "Ghewar", nameHi: "घेवर", cat: "sweets", tags: ["ghewar", "rajasthani"], tax: 500, veg: true, image: "ghewar", variants: [["1 pc", "pc", 8000, null, 25], ["500 g", "g", 28000, null, 12]] },
  { name: "Mawa Ghewar", nameHi: "मावा घेवर", cat: "sweets", tags: ["ghewar", "mawa"], tax: 500, veg: true, image: "mawa-ghewar", variants: [["1 pc", "pc", 12000, null, 20]] },
  { name: "Bikaneri Bhujia", nameHi: "बीकानेरी भुजिया", cat: "snacks", tags: ["bhujia", "bikaneri", "namkeen"], tax: 500, veg: true, image: "bikaneri-bhujia", variants: [["250 g", "g", 7000, 8000, 40], ["500 g", "g", 13000, 15000, 25]] },
  { name: "Bikaner Special Mixture", nameHi: "बीकानेर स्पेशल मिक्सचर", cat: "snacks", tags: ["mixture", "namkeen"], tax: 500, veg: true, image: "navratan", variants: [["250 g", "g", 6500, 7500, 35], ["400 g", "g", 10000, 11500, 20]] },

  // —— Classic mithai ——
  { name: "Gulab Jamun (Bikaner)", nameHi: "गुलाब जामुन", cat: "sweets", tags: ["gulab jamun", "mithai"], tax: 500, veg: true, image: "gulab-jamun", variants: [["500 g", "g", 18000, null, 20], ["1 kg", "kg", 34000, null, 12]] },
  { name: "Rasgulla (Bikaner)", nameHi: "रसगुल्ला", cat: "sweets", tags: ["rasgulla"], tax: 500, veg: true, image: "rasgulla", variants: [["500 g", "g", 16000, null, 18]] },
  { name: "Rasmalai (Bikaner)", nameHi: "रसमलाई", cat: "sweets", tags: ["rasmalai"], tax: 500, veg: true, image: "rasmalai", variants: [["500 g", "g", 28000, null, 15]] },
  { name: "Kaju Katli (Bikaner)", nameHi: "काजू कतली", cat: "sweets", tags: ["kaju katli"], tax: 500, veg: true, image: "kaju-katli", variants: [["250 g", "g", 32000, null, 15], ["500 g", "g", 60000, null, 8]] },
  { name: "Motichoor Ladoo (Bikaner)", nameHi: "मोतीचूर लड्डू", cat: "sweets", tags: ["motichoor", "laddu"], tax: 500, veg: true, image: "motichoor-ladoo", variants: [["500 g", "g", 24000, null, 15]] },
  { name: "Besan Ladoo (Bikaner)", nameHi: "बेसन लड्डू", cat: "sweets", tags: ["besan laddu"], tax: 500, veg: true, image: "besan-ladoo", variants: [["500 g", "g", 22000, null, 15]] },
  { name: "Dry Fruit Barfi", nameHi: "ड्राई फ्रूट बर्फी", cat: "sweets", tags: ["barfi", "dry fruit"], tax: 500, veg: true, image: "dryfruit-barfi", variants: [["250 g", "g", 28000, null, 12], ["500 g", "g", 52000, null, 8]] },
  { name: "Kalakand (Bikaner)", nameHi: "कलाकंद", cat: "sweets", tags: ["kalakand"], tax: 500, veg: true, image: "kalakand", variants: [["500 g", "g", 26000, null, 12]] },
  { name: "Milk Cake (Bikaner)", nameHi: "मिल्क केक", cat: "sweets", tags: ["milk cake", "mawa"], tax: 500, veg: true, image: "mawa-cake", variants: [["500 g", "g", 25000, null, 12]] },
  { name: "Peda (Bikaner)", nameHi: "पेड़ा", cat: "sweets", tags: ["peda"], tax: 500, veg: true, image: "peda", variants: [["500 g", "g", 24000, null, 15]] },
  { name: "Soan Papdi (Bikaner)", nameHi: "सोन पापड़ी", cat: "sweets", tags: ["soan papdi"], tax: 500, veg: true, image: "soan-papdi", variants: [["250 g", "g", 11000, null, 20]] },
  { name: "Balushahi (Bikaner)", nameHi: "बालूशाही", cat: "sweets", tags: ["balushahi"], tax: 500, veg: true, image: "balushahi", variants: [["500 g", "g", 20000, null, 12]] },
  { name: "Imarti (Bikaner)", nameHi: "इमरती", cat: "sweets", tags: ["imarti"], tax: 500, veg: true, image: "imarti", variants: [["250 g", "g", 9000, null, 20]] },
  { name: "Jalebi (Bikaner)", nameHi: "जलेबी", cat: "sweets", tags: ["jalebi"], tax: 500, veg: true, image: "jalebi", variants: [["250 g", "g", 8000, null, 30], ["500 g", "g", 15000, null, 15]] },
  { name: "Shrikhand (Bikaner)", nameHi: "श्रीखंड", cat: "sweets", tags: ["shrikhand"], tax: 500, veg: true, image: "shrikhand", variants: [["500 g", "g", 16000, null, 12]] },
  { name: "Coconut Barfi (Bikaner)", nameHi: "नारियल बर्फी", cat: "sweets", tags: ["nariyal barfi"], tax: 500, veg: true, image: "coconut-barfi", variants: [["500 g", "g", 20000, null, 12]] },

  // —— Namkeen ——
  { name: "Aloo Bhujia (Bikaner)", nameHi: "आलू भुजिया", cat: "snacks", tags: ["aloo bhujia", "namkeen"], tax: 500, veg: true, image: "haldiram-bhujia", variants: [["200 g", "g", 5500, 6500, 30]] },
  { name: "Sev (Bikaner)", nameHi: "सेव", cat: "snacks", tags: ["sev"], tax: 500, veg: true, image: "sev", variants: [["250 g", "g", 6000, 7000, 30]] },
  { name: "Mathri (Bikaner)", nameHi: "मठरी", cat: "snacks", tags: ["mathri"], tax: 500, veg: true, image: "mathri", variants: [["250 g", "g", 7000, null, 25]] },
  { name: "Shakarpara (Bikaner)", nameHi: "शक्करपारा", cat: "snacks", tags: ["shakarpara"], tax: 500, veg: true, image: "shakarpara", variants: [["250 g", "g", 6500, null, 25]] },
  { name: "Chikki (Bikaner)", nameHi: "चिक्की", cat: "snacks", tags: ["chikki"], tax: 500, veg: true, image: "chikki", variants: [["200 g", "g", 5000, 5500, 25]] },
  { name: "Papad (Bikaner)", nameHi: "पापड़", cat: "snacks", tags: ["papad"], tax: 500, veg: true, image: "papad", variants: [["200 g", "g", 6000, 7000, 30]] },

  // —— Bakery (review highlights: birthday cake, pastries) ——
  { name: "Birthday Cake Eggless (Bikaner)", nameHi: "बर्थडे केक (एगलेस)", cat: "bakery", tags: ["cake", "birthday"], tax: 1800, veg: true, image: "birthday-cake", variants: [["500 g", "g", 35000, null, 8], ["1 kg", "kg", 65000, null, 5]] },
  { name: "Cream Pastry (Bikaner)", nameHi: "क्रीम पेस्ट्री", cat: "bakery", tags: ["pastry"], tax: 1800, veg: true, image: "cream-pastry", variants: [["1 pc", "pc", 4000, null, 30]] },
  { name: "Chocolate Pastry (Bikaner)", nameHi: "चॉकलेट पेस्ट्री", cat: "bakery", tags: ["pastry", "chocolate"], tax: 1800, veg: true, image: "chocolate-pastry", variants: [["1 pc", "pc", 4500, null, 25]] },
  { name: "Cupcake Pack (Bikaner)", nameHi: "कपकेक", cat: "bakery", tags: ["cupcake"], tax: 1800, veg: true, image: "cupcake", variants: [["Pack of 4", "pack", 8000, 9000, 15]] },
  { name: "Assorted Chocolates", nameHi: "चॉकलेट बॉक्स", cat: "bakery", tags: ["chocolate"], tax: 1800, veg: true, image: "chocolate-box", variants: [["250 g", "g", 18000, 20000, 15]] },

  // —— Dairy / ice cream (reviews) ——
  { name: "Ice Cream Cup", nameHi: "आइसक्रीम कप", cat: "dairy-bread", tags: ["ice cream"], tax: 500, veg: true, image: "ice-cream-cup", variants: [["1 cup", "cup", 4000, null, 40], ["Family pack", "pack", 15000, null, 15]] },
  { name: "Ice Cream Cone", nameHi: "आइसक्रीम कोन", cat: "dairy-bread", tags: ["ice cream", "cone"], tax: 500, veg: true, image: "ice-cream-cone", variants: [["1 cone", "pc", 3000, null, 40]] },
  { name: "Sweet Lassi (Bikaner)", nameHi: "मीठी लस्सी", cat: "restaurant", tags: ["lassi"], tax: 500, veg: true, image: "chaas", variants: [["1 glass", "glass", 3000, null, 40]] },
  { name: "Rabri Glass", nameHi: "रबड़ी", cat: "dairy-bread", tags: ["rabri"], tax: 500, veg: true, image: "rabri-glass", variants: [["1 glass", "glass", 5000, null, 25]] },
];

function imageUrl(stem?: string) {
  if (!stem) return undefined;
  const root = join(process.cwd(), "public", "images", "products");
  for (const ext of ["webp", "jpg", "png"]) {
    if (existsSync(join(root, `${stem}.${ext}`))) return `/images/products/${stem}.${ext}`;
  }
  return undefined;
}

async function upsertItem(shopId: string, cats: Record<string, string>, p: Item) {
  const existing = await db.product.findFirst({ where: { shopId, name: p.name } });
  const img = imageUrl(p.image);
  const data = {
    categoryId: cats[p.cat]!,
    nameHi: p.nameHi,
    brand: p.brand,
    tags: p.tags ?? [],
    taxRateBps: p.tax ?? 0,
    isVeg: p.veg ?? true,
    active: true,
    ...(img ? { imageUrl: img } : {}),
  };
  if (existing) {
    await db.product.update({ where: { id: existing.id }, data });
    for (const [i, [label, unit, price, mrp, stock]] of p.variants.entries()) {
      const v = await db.productVariant.findFirst({ where: { productId: existing.id, label } });
      if (v) {
        await db.productVariant.update({
          where: { id: v.id },
          data: { unit, pricePaise: price, mrpPaise: mrp, stock: Math.max(v.stock, stock), sortOrder: i, active: true },
        });
      } else {
        await db.productVariant.create({
          data: { productId: existing.id, label, unit, pricePaise: price, mrpPaise: mrp, stock, sortOrder: i },
        });
      }
    }
    return;
  }
  await db.product.create({
    data: {
      shopId,
      name: p.name,
      ...data,
      description: "Illustrative Bikaner Misthan Bhandar catalogue — verify prices with the shop.",
      variants: {
        create: p.variants.map(([label, unit, price, mrp, stock], i) => ({
          label,
          unit,
          pricePaise: price,
          mrpPaise: mrp,
          stock,
          sortOrder: i,
        })),
      },
    },
  });
}

async function main() {
  const town = await db.town.findFirst({ where: { name: "Niwari" } });
  if (!town) throw new Error("Run npm run db:seed first (Niwari town missing)");

  const cats = Object.fromEntries((await db.category.findMany()).map((c) => [c.slug, c.id]));
  let zone = await db.serviceZone.findFirst({ where: { townId: town.id, name: "Siddha Toriya" } });
  if (!zone) {
    zone = await db.serviceZone.create({
      data: {
        townId: town.id,
        name: "Siddha Toriya",
        nameHi: "सिद्ध तोरिया",
        anchorNote: "Anchor: Bikaner Misthan Bhandar",
        centerLat: 25.3449,
        centerLng: 78.8037,
        radiusKm: 2.5,
        active: true,
      },
    });
  } else {
    await db.serviceZone.update({ where: { id: zone.id }, data: { active: true, radiusKm: 2.5 } });
  }

  const phone = "919000000040";
  const user = await db.user.upsert({
    where: { phone },
    create: { phone, role: "VENDOR", name: "Bikaner Misthan Bhandar" },
    update: { role: "VENDOR", name: "Bikaner Misthan Bhandar" },
  });
  const vp = await db.vendorProfile.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ownerName: "Abhay (Bikaner Misthan Bhandar)" },
    update: { ownerName: "Abhay (Bikaner Misthan Bhandar)" },
  });

  const categories = ["sweets", "snacks", "bakery", "dairy-bread", "restaurant"];
  const existing = await db.shop.findUnique({ where: { slug: SLUG } });
  const shop =
    existing ??
    (await db.shop.create({
      data: {
        slug: SLUG,
        name: "Bikaner Misthan Bhandar",
        nameHi: "बीकानेर मिष्ठान भंडार",
        type: "SWEETS",
        townId: town.id,
        zoneId: zone.id,
        vendorId: vp.id,
        addressLine: "Niwari Road, Siddha Toriya, Niwari, MP 472442 (Plus code 8RV3+XFC)",
        landmark: "Siddha Toriya, Niwari Road",
        lat: 25.3449,
        lng: 78.8037,
        contactPhone: phone,
        imageUrl: "/images/shops/bikaner-misthan-bhandar.webp",
        status: "ACTIVE",
        ownerVerified: true,
        complianceVerified: true,
        isAcceptingOrders: true,
        featured: true,
        commissionBps: 1000,
        minOrderPaise: 9900,
        prepTimeMinutes: 20,
        deliveryRadiusKm: 4,
        openingHours: HOURS,
        publicListingNote: "Niwari Bikaner Misthan Bhandar — sweets/namkeen/bakery; prices illustrative.",
        fssaiNo: "TEMP-FSSAI-PENDING",
        categories: { create: categories.filter((c) => cats[c]).map((slug) => ({ categoryId: cats[slug]! })) },
      },
    }));

  if (existing) {
    await db.shop.update({
      where: { id: existing.id },
      data: {
        vendorId: vp.id,
        zoneId: zone.id,
        status: "ACTIVE",
        ownerVerified: true,
        complianceVerified: true,
        isAcceptingOrders: true,
        featured: true,
        type: "SWEETS",
        name: "Bikaner Misthan Bhandar",
        nameHi: "बीकानेर मिष्ठान भंडार",
        addressLine: "Niwari Road, Siddha Toriya, Niwari, MP 472442 (Plus code 8RV3+XFC)",
        landmark: "Siddha Toriya, Niwari Road",
        lat: 25.3449,
        lng: 78.8037,
        contactPhone: phone,
        imageUrl: "/images/shops/bikaner-misthan-bhandar.webp",
        openingHours: HOURS,
        deliveryRadiusKm: 4,
        prepTimeMinutes: 20,
        publicListingNote: "Niwari Bikaner Misthan Bhandar — sweets/namkeen/bakery; prices illustrative.",
      },
    });
    for (const slug of categories) {
      if (!cats[slug]) continue;
      await db.shopCategory.upsert({
        where: { shopId_categoryId: { shopId: existing.id, categoryId: cats[slug]! } },
        create: { shopId: existing.id, categoryId: cats[slug]! },
        update: {},
      });
    }
  }

  let n = 0;
  for (const item of MENU) {
    if (!cats[item.cat]) throw new Error(`Missing category ${item.cat}`);
    await upsertItem(shop.id, cats, item);
    n++;
  }

  const { retireRemovedCategories } = await import("./retire-removed-categories");
  await retireRemovedCategories(db);

  console.log(`Bikaner Misthan Bhandar ready — ${n} products. Vendor OTP login: 9000000040`);
  console.log("Shop page: /shops/bikaner-misthan-bhandar");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
