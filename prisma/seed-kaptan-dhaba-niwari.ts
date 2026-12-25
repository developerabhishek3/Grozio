/**
 * Seeds / activates Kaptan Dhaba (Niwari Bhata, Jhansi–Khajuraho highway) with an
 * illustrative 24×7 roadside dhaba menu. Distinct from Kaptan Mishthan Bhandar (sweets).
 *
 * Public listing: Plus code 9QGG+VRR · phone +91 70000 63622 · open 24 hours.
 * Reviews highlight sev tamatar sabzi with hot rotis. Prices illustrative.
 *
 * Usage: npx tsx prisma/seed-kaptan-dhaba-niwari.ts
 */
import { existsSync } from "fs";
import { join } from "path";
import { PrismaClient } from "@prisma/client";

if (process.env.NODE_ENV === "production" && process.env.ALLOW_TEST_PROVIDERS !== "true") {
  console.error("seed-kaptan-dhaba-niwari is disabled in production");
  process.exit(1);
}

const db = new PrismaClient();

const HOURS_24 = Object.fromEntries(
  ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, [["00:00", "23:59"] as [string, string]]]),
) as Record<string, [string, string][]>;

type Item = {
  name: string;
  nameHi: string;
  cat: string;
  tags?: string[];
  tax?: number;
  veg?: boolean;
  image: string;
  variants: [string, string, number, number | null, number][];
};

const SLUG = "kaptan-dhaba";

/** Highway dhaba range — unique names + unique images (no shared leftovers). */
const MENU: Item[] = [
  // Signature / reviews
  { name: "Sev Tamatar Sabzi", nameHi: "सेव टमाटर सब्ज़ी", cat: "restaurant", tags: ["sev tamatar", "signature"], tax: 500, veg: true, image: "sev-tamatar", variants: [["1 plate", "plate", 8000, null, 80]] },
  { name: "Dhaba Thali", nameHi: "ढाबा थाली", cat: "restaurant", tags: ["thali", "combo"], tax: 500, veg: true, image: "dhaba-thali", variants: [["1 thali", "plate", 12000, null, 60]] },

  // Sabzi / dal
  { name: "Dal Fry (Dhaba)", nameHi: "दाल फ्राई", cat: "restaurant", tags: ["dal"], tax: 500, veg: true, image: "dal-fry-dhaba", variants: [["1 bowl", "bowl", 7000, null, 80]] },
  { name: "Jeera Aloo", nameHi: "जीरा आलू", cat: "restaurant", tags: ["aloo", "jeera"], tax: 500, veg: true, image: "jeera-aloo", variants: [["1 plate", "plate", 7000, null, 70]] },
  { name: "Mix Veg (Dhaba)", nameHi: "मिक्स वेज", cat: "restaurant", tags: ["mix veg"], tax: 500, veg: true, image: "mix-veg-sabzi", variants: [["1 plate", "plate", 9000, null, 60]] },
  { name: "Seasonal Sabzi (Dhaba)", nameHi: "मौसमी सब्ज़ी", cat: "restaurant", tags: ["sabzi"], tax: 500, veg: true, image: "seasonal-sabzi", variants: [["1 plate", "plate", 8000, null, 60]] },
  { name: "Kadhi Pakora (Dhaba)", nameHi: "कढ़ी पकोड़ा", cat: "restaurant", tags: ["kadhi"], tax: 500, veg: true, image: "kadhi-pakora", variants: [["1 plate", "plate", 8000, null, 50]] },
  { name: "Paneer Butter Masala (Dhaba)", nameHi: "पनीर बटर मसाला", cat: "restaurant", tags: ["paneer"], tax: 500, veg: true, image: "paneer-butter-masala", variants: [["1 plate", "plate", 14000, null, 40]] },
  { name: "Shahi Paneer (Dhaba)", nameHi: "शाही पनीर", cat: "restaurant", tags: ["paneer"], tax: 500, veg: true, image: "shahi-paneer", variants: [["1 plate", "plate", 15000, null, 35]] },

  // Breads & rice
  { name: "Tawa Roti", nameHi: "तवा रोटी", cat: "restaurant", tags: ["roti"], tax: 500, veg: true, image: "tawa-roti", variants: [["1 pc", "pc", 1000, null, 200], ["4 pcs", "pcs", 3500, null, 100]] },
  { name: "Butter Tawa Roti", nameHi: "बटर तवा रोटी", cat: "restaurant", tags: ["roti", "butter"], tax: 500, veg: true, image: "butter-tawa-roti", variants: [["1 pc", "pc", 1500, null, 150]] },
  { name: "Missi Roti (Dhaba)", nameHi: "मिस्सी रोटी", cat: "restaurant", tags: ["missi"], tax: 500, veg: true, image: "missi-roti", variants: [["1 pc", "pc", 2000, null, 80]] },
  { name: "Aloo Paratha (Dhaba)", nameHi: "आलू पराठा", cat: "restaurant", tags: ["paratha"], tax: 500, veg: true, image: "dhaba-paratha", variants: [["1 pc", "pc", 4000, null, 80], ["2 pcs", "pcs", 7000, null, 50]] },
  { name: "Gobi Paratha (Dhaba)", nameHi: "गोभी पराठा", cat: "restaurant", tags: ["paratha"], tax: 500, veg: true, image: "gobi-paratha", variants: [["1 pc", "pc", 4500, null, 60]] },
  { name: "Jeera Rice (Dhaba)", nameHi: "जीरा राइस", cat: "restaurant", tags: ["rice"], tax: 500, veg: true, image: "jeera-rice", variants: [["1 plate", "plate", 6000, null, 50]] },
  { name: "Plain Rice (Dhaba)", nameHi: "सादा चावल", cat: "restaurant", tags: ["rice"], tax: 500, veg: true, image: "plain-rice", variants: [["1 plate", "plate", 4000, null, 60]] },

  // Combos
  { name: "Dal Roti Combo", nameHi: "दाल रोटी कॉम्बो", cat: "restaurant", tags: ["combo"], tax: 500, veg: true, image: "dal-tadka-rice", variants: [["1 plate", "plate", 9000, null, 70]] },
  { name: "Kadhi Chawal (Dhaba)", nameHi: "कढ़ी चावल", cat: "restaurant", tags: ["kadhi", "rice"], tax: 500, veg: true, image: "kadhi-chawal", variants: [["1 plate", "plate", 9000, null, 50]] },
  { name: "Raita (Dhaba)", nameHi: "रायता", cat: "restaurant", tags: ["raita"], tax: 500, veg: true, image: "raita", variants: [["1 bowl", "bowl", 3000, null, 60]] },

  // Eggs / non-veg (typical highway dhaba)
  { name: "Egg Bhurji", nameHi: "अंडा भुर्जी", cat: "restaurant", tags: ["egg", "anda"], tax: 500, veg: false, image: "egg-bhurji", variants: [["1 plate", "plate", 8000, null, 50]] },
  { name: "Egg Curry Rice (Dhaba)", nameHi: "अंडा करी राइस", cat: "restaurant", tags: ["egg", "curry"], tax: 500, veg: false, image: "egg-curry-rice", variants: [["1 plate", "plate", 11000, null, 40]] },
  { name: "Dhaba Chicken Curry", nameHi: "ढाबा चिकन करी", cat: "restaurant", tags: ["chicken"], tax: 500, veg: false, image: "dhaba-chicken", variants: [["Half", "plate", 16000, null, 40], ["Full", "plate", 28000, null, 25]] },
  { name: "Butter Chicken (Dhaba)", nameHi: "बटर चिकन", cat: "restaurant", tags: ["chicken"], tax: 500, veg: false, image: "butter-chicken", variants: [["Half", "plate", 18000, null, 30], ["Full", "plate", 32000, null, 20]] },

  // Drinks
  { name: "Dhaba Masala Chai", nameHi: "मसाला चाय", cat: "restaurant", tags: ["chai", "tea"], tax: 500, veg: true, image: "dhaba-chai", variants: [["1 cup", "cup", 1500, null, 120]] },
  { name: "Sweet Lassi (Dhaba)", nameHi: "मीठी लस्सी", cat: "restaurant", tags: ["lassi"], tax: 500, veg: true, image: "chaas", variants: [["1 glass", "glass", 3000, null, 50]] },
  { name: "Nimbu Pani (Dhaba)", nameHi: "नींबू पानी", cat: "restaurant", tags: ["nimbu"], tax: 500, veg: true, image: "nimbu-pani", variants: [["1 glass", "glass", 2000, null, 60]] },
  { name: "Cold Drink (Dhaba)", nameHi: "कोल्ड ड्रिंक", cat: "restaurant", tags: ["soda"], tax: 2800, veg: true, image: "thums-up", variants: [["750 ml", "ml", 4000, null, 40]] },
];

function imageUrl(stem: string) {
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
    tags: p.tags ?? [],
    taxRateBps: p.tax ?? 500,
    isVeg: p.veg ?? null,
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
      description: "Illustrative Kaptan Dhaba menu — verify prices with the shop.",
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
  let zone = await db.serviceZone.findFirst({ where: { townId: town.id, name: "Niwari Bhata" } });
  if (!zone) {
    zone = await db.serviceZone.create({
      data: {
        townId: town.id,
        name: "Niwari Bhata",
        nameHi: "निवाड़ी भटा",
        anchorNote: "Anchor: Kaptan Dhaba (Jhansi–Khajuraho highway)",
        centerLat: 25.378,
        centerLng: 78.7776,
        radiusKm: 3,
        active: true,
      },
    });
  } else {
    await db.serviceZone.update({ where: { id: zone.id }, data: { active: true, radiusKm: 3 } });
  }

  const phone = "917000063622";
  const user = await db.user.upsert({
    where: { phone },
    create: { phone, role: "VENDOR", name: "Kaptan Dhaba" },
    update: { role: "VENDOR", name: "Kaptan Dhaba" },
  });
  const vp = await db.vendorProfile.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ownerName: "Kaptan Dhaba" },
    update: { ownerName: "Kaptan Dhaba" },
  });

  const categories = ["restaurant"];
  const existing = await db.shop.findUnique({ where: { slug: SLUG } });
  const shopData = {
    slug: SLUG,
    name: "Kaptan Dhaba",
    nameHi: "कप्तान ढाबा",
    type: "RESTAURANT" as const,
    townId: town.id,
    zoneId: zone.id,
    vendorId: vp.id,
    addressLine: "Niwari Bhata, Jhansi–Khajuraho Highway, Niwari, MP 472442 (Plus code 9QGG+VRR)",
    landmark: "Highway roadside dhaba, Niwari Bhata",
    lat: 25.378,
    lng: 78.7776,
    contactPhone: phone,
    imageUrl: "/images/shops/kaptan-dhaba.webp",
    status: "ACTIVE" as const,
    ownerVerified: true,
    complianceVerified: true,
    isAcceptingOrders: true,
    featured: true,
    commissionBps: 1000,
    minOrderPaise: 9900,
    prepTimeMinutes: 25,
    deliveryRadiusKm: 12,
    openingHours: HOURS_24,
    publicListingNote: "Kaptan Dhaba — 24×7 highway dhaba; menu prices illustrative.",
    fssaiNo: "TEMP-FSSAI-PENDING",
  };

  const shop =
    existing ??
    (await db.shop.create({
      data: {
        ...shopData,
        categories: { create: categories.filter((c) => cats[c]).map((slug) => ({ categoryId: cats[slug]! })) },
      },
    }));

  if (existing) {
    await db.shop.update({ where: { id: existing.id }, data: shopData });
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

  // Ensure no two active dishes on this shop share an imageUrl
  const products = await db.product.findMany({
    where: { shopId: shop.id, active: true },
    select: { name: true, imageUrl: true },
  });
  const byImg = new Map<string, string[]>();
  for (const p of products) {
    const k = p.imageUrl ?? "(none)";
    if (!byImg.has(k)) byImg.set(k, []);
    byImg.get(k)!.push(p.name);
  }
  const shared = [...byImg.entries()].filter(([, names]) => names.length > 1);
  if (shared.length) {
    console.warn("Shared images still present:");
    for (const [img, names] of shared) console.warn(`  ${img}: ${names.join(", ")}`);
  }

  const { retireRemovedCategories } = await import("./retire-removed-categories");
  await retireRemovedCategories(db);

  console.log(`Kaptan Dhaba ready — ${n} dishes. Vendor phone: 7000063622`);
  console.log("Shop page: /shops/kaptan-dhaba · Food Corner: /food");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
