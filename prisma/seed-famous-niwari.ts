/**
 * Activates researched famous Niwari shops within a 20 km service radius of town:
 * Shankar Mishthan Bhandar, Kherapati Store, Aapna Kirana Store.
 * Far / closed listings (Jayora Mora, Niwari Meetup Place) are deactivated.
 *
 * Menus/prices are illustrative — verify with owners before go-live.
 * Usage: npx tsx prisma/seed-famous-niwari.ts
 */
import { existsSync } from "fs";
import { join } from "path";
import { PrismaClient, type ShopType } from "@prisma/client";

if (process.env.NODE_ENV === "production" && process.env.ALLOW_TEST_PROVIDERS !== "true") {
  console.error("seed-famous-niwari is disabled in production (set ALLOW_TEST_PROVIDERS=true for staging)");
  process.exit(1);
}

const db = new PrismaClient();

const SWEETS_HOURS = Object.fromEntries(
  ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, [["07:00", "22:00"] as [string, string]]]),
);
const MART_HOURS = Object.fromEntries(
  ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, [["07:00", "21:00"] as [string, string]]]),
);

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

type FamousShop = {
  slug: string;
  name: string;
  nameHi: string;
  type: ShopType;
  addressLine: string;
  landmark?: string;
  lat: number;
  lng: number;
  phone: string;
  zone: string;
  zoneHi?: string;
  zoneLat?: number;
  zoneLng?: number;
  featured?: boolean;
  deliveryRadiusKm: number;
  minOrderPaise: number;
  prepTimeMinutes: number;
  commissionBps: number;
  hours: Record<string, [string, string][]>;
  imageUrl: string;
  note: string;
  categories: string[];
  menu: Item[];
};

function imageUrl(stem?: string) {
  if (!stem) return undefined;
  const root = join(process.cwd(), "public", "images", "products");
  for (const ext of ["webp", "jpg", "png"]) {
    if (existsSync(join(root, `${stem}.${ext}`))) return `/images/products/${stem}.${ext}`;
  }
  return undefined;
}

const SHANKAR_MENU: Item[] = [
  { name: "Gulab Jamun (Shankar)", nameHi: "गुलाब जामुन", cat: "sweets", tags: ["gulab jamun"], tax: 500, veg: true, image: "gulab-jamun", variants: [["250 g", "g", 9000, null, 30], ["500 g", "g", 17000, null, 18]] },
  { name: "Rasgulla (Shankar)", nameHi: "रसगुल्ला", cat: "sweets", tags: ["rasgulla"], tax: 500, veg: true, image: "rasgulla", variants: [["250 g", "g", 8500, null, 25]] },
  { name: "Kaju Katli (Shankar)", nameHi: "काजू कतली", cat: "sweets", tags: ["kaju katli"], tax: 500, veg: true, image: "kaju-katli", variants: [["250 g", "g", 30000, null, 12]] },
  { name: "Motichoor Ladoo (Shankar)", nameHi: "मोतीचूर लड्डू", cat: "sweets", tags: ["ladoo"], tax: 500, veg: true, image: "motichoor-ladoo", variants: [["250 g", "g", 11000, null, 20]] },
  { name: "Jalebi Fresh (Shankar)", nameHi: "ताज़ी जलेबी", cat: "sweets", tags: ["jalebi"], tax: 500, veg: true, image: "jalebi-plate", variants: [["250 g", "g", 7000, null, 40]] },
  { name: "Samosa (Shankar)", nameHi: "समोसा", cat: "restaurant", tags: ["samosa"], tax: 500, veg: true, image: "samosa", variants: [["1 pc", "pc", 1200, null, 100], ["2 pcs", "pcs", 2200, null, 80]] },
  { name: "Kachori Sabzi (Shankar)", nameHi: "कचौरी सब्ज़ी", cat: "restaurant", tags: ["kachori"], tax: 500, veg: true, image: "kachori", variants: [["2 pcs", "pcs", 4000, null, 40]] },
  { name: "Poha (Shankar)", nameHi: "पोहा", cat: "restaurant", tags: ["poha"], tax: 500, veg: true, image: "poha-plate", variants: [["1 plate", "plate", 3000, null, 50]] },
  { name: "Mathri Pack (Shankar)", nameHi: "मठरी", cat: "snacks", tags: ["mathri"], tax: 500, veg: true, image: "mathri", variants: [["250 g", "g", 6500, null, 25]] },
  { name: "Lassi (Shankar)", nameHi: "लस्सी", cat: "restaurant", tags: ["lassi"], tax: 500, veg: true, image: "chaas", variants: [["1 glass", "glass", 3000, null, 40]] },
];

const KHERAPATI_MENU: Item[] = [
  { name: "Aashirvaad Atta 5 kg", nameHi: "आशिरवाद आटा 5 किलो", cat: "grocery-staples", brand: "Aashirvaad", tax: 0, veg: true, image: "aashirvaad-atta", variants: [["5 kg", "kg", 28000, 30000, 40]] },
  { name: "Toor Dal 1 kg", nameHi: "तूर दाल 1 किलो", cat: "grocery-staples", tax: 0, veg: true, image: "toor-dal", variants: [["1 kg", "kg", 16000, 17500, 50]] },
  { name: "Moong Dal 1 kg", nameHi: "मूंग दाल 1 किलो", cat: "grocery-staples", tax: 0, veg: true, image: "moong-dal", variants: [["1 kg", "kg", 14000, 15500, 40]] },
  { name: "Fortune Oil 1 L", nameHi: "फॉर्च्यून तेल 1 लीटर", cat: "oil-masala", brand: "Fortune", tax: 500, veg: true, image: "sunflower-oil", variants: [["1 L", "L", 14500, 15500, 40]] },
  { name: "Amul Milk 1 L", nameHi: "अमूल दूध 1 लीटर", cat: "dairy-bread", brand: "Amul", tax: 0, veg: true, image: "amul-milk", variants: [["1 L", "L", 6400, null, 60]] },
  { name: "Bread", nameHi: "ब्रेड", cat: "dairy-bread", tax: 0, veg: true, image: "bread", variants: [["400 g", "g", 4000, null, 40]] },
  { name: "Haldiram Bhujia 200 g", nameHi: "हल्दीराम भुजिया", cat: "snacks", brand: "Haldiram", tax: 500, veg: true, image: "haldiram-bhujia", variants: [["200 g", "g", 5500, 6000, 40]] },
  { name: "Parle-G Family Pack", nameHi: "पारले-जी", cat: "snacks", brand: "Parle", tax: 500, veg: true, image: "parle-g", variants: [["800 g", "g", 7000, 7500, 35]] },
  { name: "Tata Tea Gold 250 g", nameHi: "टाटा टी गोल्ड", cat: "beverages", brand: "Tata", tax: 500, veg: true, image: "tata-tea-gold", variants: [["250 g", "g", 16000, 17500, 30]] },
  { name: "Surf Excel 1 kg", nameHi: "सर्फ एक्सेल", cat: "household", brand: "Surf Excel", tax: 1800, veg: true, image: "surf-excel", variants: [["1 kg", "kg", 22000, 24000, 25]] },
  { name: "Lifebuoy Soap 3-pack", nameHi: "लाइफबॉय साबुन", cat: "personal-care", brand: "Lifebuoy", tax: 1800, veg: true, image: "bathing-soap", variants: [["3 pcs", "pcs", 7500, 8500, 40]] },
  { name: "Bisleri 1 L", nameHi: "बिसलेरी", cat: "beverages", brand: "Bisleri", tax: 1800, veg: true, image: "bisleri", variants: [["1 L", "L", 2000, null, 80]] },
];

const AAPNA_MENU: Item[] = [
  { name: "Pillsbury Atta 5 kg", nameHi: "पिल्सबरी आटा", cat: "grocery-staples", brand: "Pillsbury", tax: 0, veg: true, image: "pillsbury-atta", variants: [["5 kg", "kg", 27500, 29500, 30]] },
  { name: "Chana Dal 1 kg", nameHi: "चना दाल", cat: "grocery-staples", tax: 0, veg: true, image: "chana-dal", variants: [["1 kg", "kg", 12000, 13500, 40]] },
  { name: "Mustard Oil 1 L", nameHi: "सरसों तेल", cat: "oil-masala", tax: 500, veg: true, image: "fortune-mustard-oil", variants: [["1 L", "L", 16000, 17500, 35]] },
  { name: "MDH Garam Masala 100 g", nameHi: "एमडीएच गरम मसाला", cat: "oil-masala", brand: "MDH", tax: 500, veg: true, image: "garam-masala", variants: [["100 g", "g", 8500, 9500, 40]] },
  { name: "Kurkure 90 g", nameHi: "कुरकुरे", cat: "snacks", brand: "Kurkure", tax: 1800, veg: true, image: "kurkure", variants: [["90 g", "g", 2000, null, 60]] },
  { name: "Lay's Classic 52 g", nameHi: "लेज़", cat: "snacks", brand: "Lay's", tax: 1800, veg: true, image: "lays", variants: [["52 g", "g", 2000, null, 60]] },
  { name: "Thums Up 750 ml", nameHi: "थम्स अप", cat: "beverages", brand: "Thums Up", tax: 2800, veg: true, image: "thums-up", variants: [["750 ml", "ml", 4000, null, 50]] },
  { name: "Vim Dishwash 500 ml", nameHi: "विम", cat: "household", brand: "Vim", tax: 1800, veg: true, image: "dishwash-liquid", variants: [["500 ml", "ml", 9500, 10500, 30]] },
  { name: "Clinic Plus Shampoo 180 ml", nameHi: "क्लिनिक प्लस", cat: "personal-care", brand: "Clinic Plus", tax: 1800, veg: true, image: "clinic-plus", variants: [["180 ml", "ml", 12000, 13500, 25]] },
  { name: "Candle Pack", nameHi: "मोमबत्ती पैक", cat: "household", tax: 1800, veg: true, image: "candles", variants: [["12 pcs", "pcs", 5000, null, 40]] },
];

const SHOPS: FamousShop[] = [
  {
    slug: "shankar-mishthan-bhandar",
    name: "Shankar Mishthan Bhandar",
    nameHi: "शंकर मिष्ठान भंडार",
    type: "SWEETS",
    addressLine: "Shop No. 02, near Rajani Kirana Store, Niwari, MP 472442",
    landmark: "Near Rajani Kirana Store",
    lat: 25.3497,
    lng: 78.8005,
    phone: "919636763155",
    zone: "Niwari Road",
    featured: true,
    deliveryRadiusKm: 20,
    minOrderPaise: 9900,
    prepTimeMinutes: 15,
    commissionBps: 1000,
    hours: SWEETS_HOURS,
    imageUrl: "/images/shops/shankar-mishthan-bhandar.webp",
    note: "Niwari town mithai & snacks — prices illustrative.",
    categories: ["sweets", "restaurant", "snacks"],
    menu: SHANKAR_MENU,
  },
  {
    slug: "kherapati-phool-bhandar",
    name: "Kherapati Store",
    nameHi: "खेरापति स्टोर",
    type: "GROCERY",
    addressLine: "Kena, Niwari, MP 472442",
    landmark: "Kena market",
    lat: 25.3523,
    lng: 78.8011,
    phone: "919752427268",
    zone: "Kena",
    featured: false,
    deliveryRadiusKm: 20,
    minOrderPaise: 14900,
    prepTimeMinutes: 15,
    commissionBps: 700,
    hours: MART_HOURS,
    imageUrl: "/images/shops/kherapati-phool-bhandar.webp",
    note: "Kena grocery / general mart — catalogue prices illustrative.",
    categories: ["grocery-staples", "oil-masala", "dairy-bread", "snacks"],
    menu: KHERAPATI_MENU,
  },
  {
    slug: "aapna-kirana-store",
    name: "Aapna Kirana Store",
    nameHi: "आपना किराना स्टोर",
    type: "GENERAL",
    addressLine: "Tigela, Niwari, MP 472442",
    landmark: "Tigela",
    lat: 25.3686,
    lng: 78.8125,
    phone: "917869448243",
    zone: "Tigela",
    featured: false,
    deliveryRadiusKm: 20,
    minOrderPaise: 9900,
    prepTimeMinutes: 15,
    commissionBps: 800,
    hours: MART_HOURS,
    imageUrl: "/images/shops/aapna-kirana-store.webp",
    note: "Tigela kirana store — catalogue prices illustrative.",
    categories: ["grocery-staples", "oil-masala", "snacks"],
    menu: AAPNA_MENU,
  },
];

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
    adminDisabled: false,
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
      description: "Illustrative catalogue — verify prices with the shop.",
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

async function ensureZone(townId: string, shop: FamousShop) {
  let zone = await db.serviceZone.findFirst({ where: { townId, name: shop.zone } });
  if (!zone) {
    zone = await db.serviceZone.create({
      data: {
        townId,
        name: shop.zone,
        nameHi: shop.zoneHi ?? shop.zone,
        anchorNote: `Anchor: ${shop.name}`,
        centerLat: shop.zoneLat ?? shop.lat,
        centerLng: shop.zoneLng ?? shop.lng,
        radiusKm: shop.zone === "Jayora Mora" ? 5 : 3,
        active: true,
      },
    });
  } else {
    await db.serviceZone.update({ where: { id: zone.id }, data: { active: true } });
  }
  return zone;
}

async function main() {
  const town = await db.town.findFirst({ where: { name: "Niwari" } });
  if (!town) throw new Error("Run npm run db:seed first (Niwari town missing)");

  const cats = Object.fromEntries((await db.category.findMany()).map((c) => [c.slug, c.id]));
  await db.setting.upsert({
    where: { key: "operations" },
    create: { key: "operations", value: { foodEnabled: true, pharmacyEnabled: true, autoAssignRiders: false } },
    update: { value: { foodEnabled: true, pharmacyEnabled: true, autoAssignRiders: false } },
  });

  // Hard cap: platform delivers at most 20 km; only seed shops inside that radius of Niwari.
  const delivery = {
    mode: "DISTANCE",
    flatFeePaise: 2000,
    slabs: [
      { uptoKm: 2, feePaise: 1500 },
      { uptoKm: 4, feePaise: 2000 },
      { uptoKm: 6, feePaise: 3000 },
      { uptoKm: 12, feePaise: 5000 },
      { uptoKm: 20, feePaise: 7000 },
    ],
    maxDistanceKm: 20,
    freeDeliveryAbovePaise: null,
    freeDeliveryCampaignUntil: null,
    riderBasePayPaise: 2000,
    riderPerKmPaise: 300,
    avgSpeedKmph: 18,
  };
  await db.setting.upsert({
    where: { key: "delivery" },
    create: { key: "delivery", value: delivery },
    update: { value: delivery },
  });

  // Outside 20 km of Niwari town centre — hide from customers.
  const HIDDEN = ["shri-ganesh-gujiya", "ramraja-misthan-jyora", "niwari-meetup-place"];
  for (const slug of HIDDEN) {
    await db.shop.updateMany({
      where: { slug },
      data: { status: "SUSPENDED", isAcceptingOrders: false, featured: false },
    });
  }
  await db.serviceZone.updateMany({ where: { name: "Jayora Mora" }, data: { active: false } });

  await db.shop.updateMany({
    where: { deliveryRadiusKm: { gt: 20 } },
    data: { deliveryRadiusKm: 20 },
  });

  let shopCount = 0;
  let itemCount = 0;

  for (const shop of SHOPS) {
    for (const c of shop.categories) {
      if (!cats[c]) throw new Error(`Missing category ${c}`);
    }
    for (const item of shop.menu) {
      if (!cats[item.cat]) throw new Error(`Missing category ${item.cat} for ${item.name}`);
    }

    const zone = await ensureZone(town.id, shop);
    const user = await db.user.upsert({
      where: { phone: shop.phone },
      create: { phone: shop.phone, role: "VENDOR", name: shop.name },
      update: { role: "VENDOR", name: shop.name },
    });
    const vp = await db.vendorProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ownerName: shop.name },
      update: { ownerName: shop.name },
    });

    const existing = await db.shop.findUnique({ where: { slug: shop.slug } });
    const shopData = {
      slug: shop.slug,
      name: shop.name,
      nameHi: shop.nameHi,
      type: shop.type,
      townId: town.id,
      zoneId: zone.id,
      vendorId: vp.id,
      addressLine: shop.addressLine,
      landmark: shop.landmark,
      lat: shop.lat,
      lng: shop.lng,
      contactPhone: shop.phone,
      imageUrl: shop.imageUrl,
      status: "ACTIVE" as const,
      ownerVerified: true,
      complianceVerified: true,
      isAcceptingOrders: true,
      featured: shop.featured ?? false,
      commissionBps: shop.commissionBps,
      minOrderPaise: shop.minOrderPaise,
      prepTimeMinutes: shop.prepTimeMinutes,
      deliveryRadiusKm: shop.deliveryRadiusKm,
      openingHours: shop.hours,
      publicListingNote: shop.note,
      fssaiNo: shop.type === "GROCERY" || shop.type === "GENERAL" ? null : "TEMP-FSSAI-PENDING",
    };

    const row =
      existing ??
      (await db.shop.create({
        data: {
          ...shopData,
          categories: { create: shop.categories.map((slug) => ({ categoryId: cats[slug]! })) },
        },
      }));

    if (existing) {
      await db.shop.update({ where: { id: existing.id }, data: shopData });
      for (const slug of shop.categories) {
        await db.shopCategory.upsert({
          where: { shopId_categoryId: { shopId: existing.id, categoryId: cats[slug]! } },
          create: { shopId: existing.id, categoryId: cats[slug]! },
          update: {},
        });
      }
    }

    for (const item of shop.menu) {
      await upsertItem(row.id, cats, item);
      itemCount++;
    }
    shopCount++;
    console.log(`✓ ${shop.name} — ${shop.menu.length} items · /shops/${shop.slug}`);
  }

  const { retireRemovedCategories } = await import("./retire-removed-categories");
  await retireRemovedCategories(db);

  console.log(`Famous Niwari shops ready: ${shopCount} shops, ${itemCount} item definitions.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
