/**
 * Seeds real Niwari-area food kitchens into Food Corner (restaurants, chat, bakery)
 * with illustrative menus at typical local prices. Safe to re-run (upserts by slug).
 *
 * Usage: npx tsx prisma/seed-food-niwari.ts
 */
import { PrismaClient, type ShopType } from "@prisma/client";

const db = new PrismaClient();

const HOURS: Record<string, [string, string][]> = Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, [["09:00", "23:00"] as [string, string]]]));
const SWEETS_HOURS: Record<string, [string, string][]> = Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, [["07:00", "22:00"] as [string, string]]]));

type Dish = {
  name: string;
  nameHi: string;
  cat: string;
  veg?: boolean;
  tax?: number;
  variants: [string, string, number, number | null, number][];
};

type Kitchen = {
  slug: string;
  name: string;
  nameHi: string;
  type: ShopType;
  addressLine: string;
  landmark?: string;
  lat: number;
  lng: number;
  phone?: string;
  zone: string;
  hours?: Record<string, [string, string][]>;
  categories: string[];
  menu: Dish[];
};

/** Local Niwari kitchens commonly listed for delivery / dine-in (illustrative menus). */
const KITCHENS: Kitchen[] = [
  {
    slug: "orchha-kitchen-cafe",
    name: "The Orchha Kitchen & Cafe",
    nameHi: "द ओरछा किचन एंड कैफ़े",
    type: "RESTAURANT",
    addressLine: "Tahsil Road, opposite Police Station, Niwari, MP 472442",
    landmark: "Opposite Police Station",
    lat: 25.3518,
    lng: 78.802,
    zone: "Civil Line",
    categories: ["restaurant", "snacks"],
    menu: [
      { name: "Veg Thali", nameHi: "वेज थाली", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 12000, 14000, 40]] },
      { name: "Dal Tadka + Rice", nameHi: "दाल तड़का राइस", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 9000, null, 40]] },
      { name: "Paneer Butter Masala", nameHi: "पनीर बटर मसाला", cat: "restaurant", veg: true, tax: 500, variants: [["Full", "plate", 16000, 18000, 30]] },
      { name: "Shahi Paneer", nameHi: "शाही पनीर", cat: "restaurant", veg: true, tax: 500, variants: [["Full", "plate", 17000, null, 25]] },
      { name: "Mix Veg", nameHi: "मिक्स वेज", cat: "restaurant", veg: true, tax: 500, variants: [["Full", "plate", 11000, null, 30]] },
      { name: "Butter Naan", nameHi: "बटर नान", cat: "restaurant", veg: true, tax: 500, variants: [["1 pc", "pc", 3500, null, 80]] },
      { name: "Tandoori Roti", nameHi: "तंदूरी रोटी", cat: "restaurant", veg: true, tax: 500, variants: [["1 pc", "pc", 1500, null, 100]] },
      { name: "Veg Fried Rice", nameHi: "वेज फ्राइड राइस", cat: "restaurant", veg: true, tax: 500, variants: [["Full", "plate", 10000, null, 35]] },
      { name: "Veg Chowmein", nameHi: "वेज चाउमीन", cat: "restaurant", veg: true, tax: 500, variants: [["Full", "plate", 9000, 10000, 35]] },
      { name: "Chilli Paneer", nameHi: "चिली पनीर", cat: "restaurant", veg: true, tax: 500, variants: [["Full", "plate", 15000, null, 25]] },
      { name: "Cold Coffee", nameHi: "कोल्ड कॉफ़ी", cat: "restaurant", veg: true, tax: 1800, variants: [["1 glass", "glass", 6000, null, 40]] },
      { name: "Masala Chai", nameHi: "मसाला चाय", cat: "restaurant", veg: true, tax: 500, variants: [["1 cup", "cup", 1500, null, 80]] },
    ],
  },
  {
    slug: "preeti-chat-bhandar",
    name: "Preeti Chat Bhandar",
    nameHi: "प्रीति चाट भंडार",
    type: "RESTAURANT",
    addressLine: "Bada Gaon Gate, Niwari, MP 472442",
    landmark: "Bada Gaon Gate",
    lat: 25.3485,
    lng: 78.7985,
    phone: "919616392316",
    zone: "Niwari Road",
    categories: ["restaurant", "snacks"],
    menu: [
      { name: "Aloo Tikki Chaat", nameHi: "आलू टिक्की चाट", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 4000, null, 60]] },
      { name: "Bhalla Papdi", nameHi: "भल्ला पापड़ी", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 5000, null, 50]] },
      { name: "Raj Kachori", nameHi: "राज कचौरी", cat: "restaurant", veg: true, tax: 500, variants: [["1 pc", "pc", 6000, null, 40]] },
      { name: "Sev Puri", nameHi: "सेव पुरी", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 4000, null, 50]] },
      { name: "Pani Puri", nameHi: "पानी पुरी", cat: "restaurant", veg: true, tax: 500, variants: [["6 pcs", "pcs", 3000, null, 80]] },
      { name: "Dahi Bhalle", nameHi: "दही भल्ले", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 5000, null, 40]] },
      { name: "Samosa Chaat", nameHi: "समोसा चाट", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 4500, null, 50]] },
      { name: "Fruit Cream", nameHi: "फ्रूट क्रीम", cat: "restaurant", veg: true, tax: 500, variants: [["1 cup", "cup", 5000, null, 30]] },
      { name: "Lassi Sweet", nameHi: "मीठी लस्सी", cat: "restaurant", veg: true, tax: 500, variants: [["1 glass", "glass", 4000, null, 40]] },
      { name: "Nimbu Pani", nameHi: "नींबू पानी", cat: "restaurant", veg: true, tax: 500, variants: [["1 glass", "glass", 2000, null, 60]] },
    ],
  },
  {
    slug: "royal-fast-food-niwari",
    name: "Royal Fast Food",
    nameHi: "रॉयल फ़ास्ट फ़ूड",
    type: "RESTAURANT",
    addressLine: "Near Canara Bank, Civil Lines, Niwari, MP 472442",
    landmark: "Near Canara Bank",
    lat: 25.3525,
    lng: 78.804,
    zone: "Civil Line",
    categories: ["restaurant", "snacks"],
    menu: [
      { name: "Veg Burger", nameHi: "वेज बर्गर", cat: "restaurant", veg: true, tax: 500, variants: [["1 pc", "pc", 5000, 6000, 50]] },
      { name: "Cheese Burger", nameHi: "चीज़ बर्गर", cat: "restaurant", veg: true, tax: 500, variants: [["1 pc", "pc", 7000, null, 40]] },
      { name: "Veg Sandwich", nameHi: "वेज सैंडविच", cat: "restaurant", veg: true, tax: 500, variants: [["1 pc", "pc", 4500, null, 40]] },
      { name: "Grilled Sandwich", nameHi: "ग्रिल्ड सैंडविच", cat: "restaurant", veg: true, tax: 500, variants: [["1 pc", "pc", 6000, null, 35]] },
      { name: "French Fries", nameHi: "फ़्रेंच फ़्राइज़", cat: "restaurant", veg: true, tax: 500, variants: [["Regular", "plate", 5000, null, 50]] },
      { name: "Veg Maggi", nameHi: "वेज मैगी", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 4000, null, 50]] },
      { name: "Cheese Maggi", nameHi: "चीज़ मैगी", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 5500, null, 40]] },
      { name: "Paneer Roll", nameHi: "पनीर रोल", cat: "restaurant", veg: true, tax: 500, variants: [["1 pc", "pc", 7000, null, 40]] },
      { name: "Veg Momos (Steam)", nameHi: "वेज मोमोज़", cat: "restaurant", veg: true, tax: 500, variants: [["8 pcs", "pcs", 8000, null, 40]] },
      { name: "Cold Drink", nameHi: "कोल्ड ड्रिंक", cat: "restaurant", veg: true, tax: 2800, variants: [["750 ml", "ml", 4000, null, 60]] },
    ],
  },
  {
    slug: "avadh-foods-niwari",
    name: "Avadh Foods",
    nameHi: "अवध फ़ूड्स",
    type: "RESTAURANT",
    addressLine: "Tigela, near Sidhi Vinayak filling station, Niwari, MP 472442",
    landmark: "Near Sidhi Vinayak petrol pump",
    lat: 25.356,
    lng: 78.793,
    zone: "Tigela",
    categories: ["restaurant"],
    menu: [
      { name: "Chicken Biryani", nameHi: "चिकन बिरयानी", cat: "restaurant", veg: false, tax: 500, variants: [["Full", "plate", 18000, 20000, 30]] },
      { name: "Veg Biryani", nameHi: "वेज बिरयानी", cat: "restaurant", veg: true, tax: 500, variants: [["Full", "plate", 12000, null, 35]] },
      { name: "Egg Curry + Rice", nameHi: "अंडा करी राइस", cat: "restaurant", veg: false, tax: 500, variants: [["1 plate", "plate", 11000, null, 30]] },
      { name: "Chicken Curry", nameHi: "चिकन करी", cat: "restaurant", veg: false, tax: 500, variants: [["Full", "plate", 16000, null, 25]] },
      { name: "Butter Chicken", nameHi: "बटर चिकन", cat: "restaurant", veg: false, tax: 500, variants: [["Full", "plate", 20000, null, 20]] },
      { name: "Tandoori Roti", nameHi: "तंदूरी रोटी", cat: "restaurant", veg: true, tax: 500, variants: [["1 pc", "pc", 1500, null, 80]] },
      { name: "Jeera Rice", nameHi: "जीरा राइस", cat: "restaurant", veg: true, tax: 500, variants: [["Full", "plate", 7000, null, 40]] },
      { name: "Raita", nameHi: "रायता", cat: "restaurant", veg: true, tax: 500, variants: [["1 bowl", "bowl", 3000, null, 40]] },
      { name: "Gulab Jamun", nameHi: "गुलाब जामुन", cat: "sweets", veg: true, tax: 500, variants: [["2 pcs", "pcs", 4000, null, 40]] },
    ],
  },
  {
    slug: "indiana-restaurant-niwari",
    name: "Indiana Restaurant",
    nameHi: "इंडियाना रेस्टोरेंट",
    type: "RESTAURANT",
    addressLine: "Niwari, Madhya Pradesh 472442",
    lat: 25.3502,
    lng: 78.7995,
    zone: "Niwari Road",
    categories: ["restaurant"],
    menu: [
      { name: "Margherita Pizza", nameHi: "मार्गरिता पिज़्ज़ा", cat: "restaurant", veg: true, tax: 500, variants: [["Regular", "pc", 15000, 18000, 25], ["Large", "pc", 25000, 28000, 15]] },
      { name: "Veg Loaded Pizza", nameHi: "वेज लोडेड पिज़्ज़ा", cat: "restaurant", veg: true, tax: 500, variants: [["Regular", "pc", 18000, null, 20]] },
      { name: "Paneer Pizza", nameHi: "पनीर पिज़्ज़ा", cat: "restaurant", veg: true, tax: 500, variants: [["Regular", "pc", 20000, null, 20]] },
      { name: "Garlic Bread", nameHi: "गार्लिक ब्रेड", cat: "restaurant", veg: true, tax: 500, variants: [["4 pcs", "pcs", 8000, null, 30]] },
      { name: "Pasta White Sauce", nameHi: "पास्ता व्हाइट सॉस", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 14000, null, 25]] },
      { name: "Pasta Red Sauce", nameHi: "पास्ता रेड सॉस", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 13000, null, 25]] },
      { name: "Veg Burger Combo", nameHi: "वेज बर्गर कॉम्बो", cat: "restaurant", veg: true, tax: 500, variants: [["Burger + Fries", "combo", 12000, null, 30]] },
      { name: "Cold Coffee", nameHi: "कोल्ड कॉफ़ी", cat: "restaurant", veg: true, tax: 1800, variants: [["1 glass", "glass", 7000, null, 30]] },
    ],
  },
  {
    slug: "bhola-restaurant-niwari",
    name: "Bhola Restaurant",
    nameHi: "भोला रेस्टोरेंट",
    type: "RESTAURANT",
    addressLine: "Niwari, Madhya Pradesh 472442",
    lat: 25.349,
    lng: 78.8015,
    zone: "Civil Line",
    hours: Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, [["09:00", "20:00"]]])),
    categories: ["restaurant"],
    menu: [
      { name: "Aloo Paratha", nameHi: "आलू पराठा", cat: "restaurant", veg: true, tax: 500, variants: [["2 pcs", "pcs", 6000, null, 50]] },
      { name: "Gobi Paratha", nameHi: "गोभी पराठा", cat: "restaurant", veg: true, tax: 500, variants: [["2 pcs", "pcs", 7000, null, 40]] },
      { name: "Paneer Paratha", nameHi: "पनीर पराठा", cat: "restaurant", veg: true, tax: 500, variants: [["2 pcs", "pcs", 9000, null, 35]] },
      { name: "Poha Jalebi Combo", nameHi: "पोहा जलेबी कॉम्बो", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 5000, null, 50]] },
      { name: "Idli Sambar", nameHi: "इडली सांभर", cat: "restaurant", veg: true, tax: 500, variants: [["2 pcs", "pcs", 5000, null, 40]] },
      { name: "Masala Dosa", nameHi: "मसाला डोसा", cat: "restaurant", veg: true, tax: 500, variants: [["1 pc", "pc", 8000, null, 35]] },
      { name: "Curd Rice", nameHi: "दही चावल", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 6000, null, 30]] },
      { name: "Filter Coffee", nameHi: "फ़िल्टर कॉफ़ी", cat: "restaurant", veg: true, tax: 500, variants: [["1 cup", "cup", 2500, null, 50]] },
    ],
  },
  {
    slug: "bundeli-restaurant-niwari",
    name: "Bundeli Restaurant",
    nameHi: "बुंदेली रेस्टोरेंट",
    type: "RESTAURANT",
    addressLine: "Niwari, Madhya Pradesh 472442",
    lat: 25.353,
    lng: 78.7975,
    zone: "Tigela",
    categories: ["restaurant"],
    menu: [
      { name: "Bundeli Thali", nameHi: "बुंदेली थाली", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 14000, 16000, 30]] },
      { name: "Bafla Sabzi", nameHi: "बाफ़ला सब्ज़ी", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 10000, null, 30]] },
      { name: "Dal Baati", nameHi: "दाल बाटी", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 11000, null, 30]] },
      { name: "Kadhi Chawal", nameHi: "कढ़ी चावल", cat: "restaurant", veg: true, tax: 500, variants: [["1 plate", "plate", 8000, null, 35]] },
      { name: "Seasonal Sabzi", nameHi: "सीजनल सब्ज़ी", cat: "restaurant", veg: true, tax: 500, variants: [["Full", "plate", 9000, null, 30]] },
      { name: "Missi Roti", nameHi: "मिस्सी रोटी", cat: "restaurant", veg: true, tax: 500, variants: [["2 pcs", "pcs", 4000, null, 50]] },
      { name: "Churma", nameHi: "चूरमा", cat: "sweets", veg: true, tax: 500, variants: [["1 bowl", "bowl", 5000, null, 25]] },
    ],
  },
  {
    slug: "cafe-no-mads-niwari",
    name: "Cafe No-Mads",
    nameHi: "कैफ़े नो-मैड्स",
    type: "RESTAURANT",
    addressLine: "Niwari, Madhya Pradesh 472442",
    lat: 25.3512,
    lng: 78.8055,
    zone: "Civil Line",
    hours: Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, [["08:30", "22:00"]]])),
    categories: ["restaurant", "bakery"],
    menu: [
      { name: "Veg Manchurian", nameHi: "वेज मंचूरियन", cat: "restaurant", veg: true, tax: 500, variants: [["Dry", "plate", 12000, null, 30], ["Gravy", "plate", 13000, null, 25]] },
      { name: "Hakka Noodles", nameHi: "हक्का नूडल्स", cat: "restaurant", veg: true, tax: 500, variants: [["Full", "plate", 11000, null, 30]] },
      { name: "Spring Roll", nameHi: "स्प्रिंग रोल", cat: "restaurant", veg: true, tax: 500, variants: [["4 pcs", "pcs", 9000, null, 30]] },
      { name: "Paneer Chilli Dry", nameHi: "पनीर चिली ड्राई", cat: "restaurant", veg: true, tax: 500, variants: [["Full", "plate", 15000, null, 25]] },
      { name: "Hot Chocolate", nameHi: "हॉट चॉकलेट", cat: "restaurant", veg: true, tax: 1800, variants: [["1 cup", "cup", 8000, null, 30]] },
      { name: "Lemon Tea", nameHi: "लेमन टी", cat: "restaurant", veg: true, tax: 500, variants: [["1 cup", "cup", 3000, null, 40]] },
      { name: "Brownie", nameHi: "ब्राउनी", cat: "bakery", veg: true, tax: 1800, variants: [["1 pc", "pc", 7000, null, 25]] },
      { name: "Chocolate Shake", nameHi: "चॉकलेट शेक", cat: "restaurant", veg: true, tax: 1800, variants: [["1 glass", "glass", 9000, null, 30]] },
    ],
  },
  {
    slug: "niwari-bakery-house",
    name: "Niwari Bakery House",
    nameHi: "निवाड़ी बेकरी हाउस",
    type: "BAKERY",
    addressLine: "Main Market, Niwari, MP 472442",
    lat: 25.3508,
    lng: 78.801,
    zone: "Civil Line",
    hours: SWEETS_HOURS,
    categories: ["bakery", "snacks"],
    menu: [
      { name: "Fresh Bread", nameHi: "ताज़ी ब्रेड", cat: "bakery", veg: true, tax: 500, variants: [["400 g", "g", 4000, null, 40]] },
      { name: "Pav Bun", nameHi: "पाव बन", cat: "bakery", veg: true, tax: 500, variants: [["6 pcs", "pcs", 3000, null, 50]] },
      { name: "Cream Roll", nameHi: "क्रीम रोल", cat: "bakery", veg: true, tax: 1800, variants: [["1 pc", "pc", 2500, null, 40]] },
      { name: "Pastry", nameHi: "पेस्ट्री", cat: "bakery", veg: true, tax: 1800, variants: [["1 pc", "pc", 5000, null, 30]] },
      { name: "Birthday Cake (Eggless)", nameHi: "बर्थडे केक", cat: "bakery", veg: true, tax: 1800, variants: [["500 g", "g", 35000, null, 10], ["1 kg", "kg", 60000, null, 8]] },
      { name: "Cookies Pack", nameHi: "कुकीज़ पैक", cat: "bakery", veg: true, tax: 1800, variants: [["200 g", "g", 6000, null, 25]] },
      { name: "Rusk", nameHi: "रस्क", cat: "bakery", veg: true, tax: 1800, variants: [["250 g", "g", 5000, null, 30]] },
      { name: "Tea Cake Slice", nameHi: "टी केक", cat: "bakery", veg: true, tax: 1800, variants: [["1 slice", "pc", 3000, null, 35]] },
    ],
  },
];

async function upsertDish(shopId: string, cats: Record<string, string>, d: Dish) {
  const existing = await db.product.findFirst({ where: { shopId, name: d.name } });
  const data = {
    categoryId: cats[d.cat]!,
    nameHi: d.nameHi,
    tags: [] as string[],
    taxRateBps: d.tax ?? 500,
    isVeg: d.veg ?? null,
    active: true,
    adminDisabled: false,
  };
  if (existing) {
    await db.product.update({ where: { id: existing.id }, data });
    for (const [i, [label, unit, price, mrp, stock]] of d.variants.entries()) {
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
      name: d.name,
      ...data,
      description: "Local Niwari menu — prices are illustrative; shop can update anytime.",
      variants: {
        create: d.variants.map(([label, unit, price, mrp, stock], i) => ({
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
  const zones = Object.fromEntries((await db.serviceZone.findMany({ where: { townId: town.id } })).map((z) => [z.name, z.id]));

  await db.serviceZone.updateMany({ where: { townId: town.id }, data: { active: true, radiusKm: 3 } });
  await db.setting.upsert({
    where: { key: "operations" },
    create: { key: "operations", value: { foodEnabled: true, pharmacyEnabled: true, autoAssignRiders: false } },
    update: { value: { foodEnabled: true, pharmacyEnabled: true, autoAssignRiders: false } },
  });

  // Ensure existing Kaptan sweets shop is food-orderable
  await db.shop.updateMany({
    where: { slug: "kaptan-mishthan-bhandar" },
    data: { status: "ACTIVE", complianceVerified: true, isAcceptingOrders: true, openingHours: SWEETS_HOURS },
  });

  let kitchenCount = 0;
  let dishCount = 0;
  let vendorN = 30; // phones 919000000030+

  for (const k of KITCHENS) {
    const phone = k.phone ?? `9190000000${String(vendorN++).padStart(2, "0")}`;
    const user = await db.user.upsert({
      where: { phone },
      create: { phone, role: "VENDOR", name: k.name },
      update: { role: "VENDOR" },
    });
    const vp = await db.vendorProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ownerName: k.name },
      update: {},
    });

    const existing = await db.shop.findUnique({ where: { slug: k.slug } });
    const shop =
      existing ??
      (await db.shop.create({
        data: {
          slug: k.slug,
          name: k.name,
          nameHi: k.nameHi,
          type: k.type,
          townId: town.id,
          zoneId: zones[k.zone] ?? null,
          vendorId: vp.id,
          addressLine: k.addressLine,
          landmark: k.landmark,
          lat: k.lat,
          lng: k.lng,
          contactPhone: phone,
          status: "ACTIVE",
          ownerVerified: true,
          complianceVerified: true,
          isAcceptingOrders: true,
          featured: k.type === "RESTAURANT",
          commissionBps: 1000,
          minOrderPaise: 9900,
          prepTimeMinutes: 25,
          deliveryRadiusKm: 4,
          openingHours: k.hours ?? HOURS,
          publicListingNote: "Niwari Food Corner — menu prices illustrative; verify with shop.",
          fssaiNo: "TEMP-FSSAI-PENDING",
          categories: { create: k.categories.filter((c) => cats[c]).map((slug) => ({ categoryId: cats[slug]! })) },
        },
      }));

    if (existing) {
      await db.shop.update({
        where: { id: existing.id },
        data: {
          vendorId: vp.id,
          status: "ACTIVE",
          ownerVerified: true,
          complianceVerified: true,
          isAcceptingOrders: true,
          type: k.type,
          addressLine: k.addressLine,
          landmark: k.landmark,
          lat: k.lat,
          lng: k.lng,
          contactPhone: phone,
          openingHours: k.hours ?? HOURS,
          deliveryRadiusKm: 4,
          featured: k.type === "RESTAURANT",
        },
      });
      for (const slug of k.categories) {
        if (!cats[slug]) continue;
        await db.shopCategory.upsert({
          where: { shopId_categoryId: { shopId: existing.id, categoryId: cats[slug]! } },
          create: { shopId: existing.id, categoryId: cats[slug]! },
          update: {},
        });
      }
    }

    for (const d of k.menu) {
      if (!cats[d.cat]) throw new Error(`Missing category ${d.cat}`);
      await upsertDish(shop.id, cats, d);
      dishCount++;
    }
    kitchenCount++;
  }

  // Do not add a Food Corner promo banner — home already has a Food Corner tile.

  const { retireRemovedCategories } = await import("./retire-removed-categories");
  await retireRemovedCategories(db);

  console.log(`Food Corner ready: ${kitchenCount} kitchens, ${dishCount} dish definitions.`);
  console.log("Open http://localhost:3000/food — filter Restaurants / Sweets / Bakery.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
