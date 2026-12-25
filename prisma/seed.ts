/**
 * Production-safe seed: platform settings, Niwari town, candidate delivery zones (inactive),
 * categories, the Super Admin account and the five researched businesses as LEAD records.
 *
 * LEAD shops are never shown to customers. They become ACTIVE only after the Super Admin
 * has physically verified the owner, address, hours, catalogue and delivery willingness.
 */
import { PrismaClient, type ShopType } from "@prisma/client";
import { DEFAULT_SETTINGS } from "../src/server/settings-defaults";

const db = new PrismaClient();

const HOURS_TO_CONFIRM = {
  mon: [["08:00", "21:00"]],
  tue: [["08:00", "21:00"]],
  wed: [["08:00", "21:00"]],
  thu: [["08:00", "21:00"]],
  fri: [["08:00", "21:00"]],
  sat: [["08:00", "21:00"]],
  sun: [["09:00", "20:00"]],
};

export const CATEGORIES = [
  { slug: "grocery-staples", name: "Atta, Rice & Dal", nameHi: "आटा, चावल और दाल", icon: "🌾", sortOrder: 1 },
  { slug: "oil-masala", name: "Oil, Ghee & Masala", nameHi: "तेल, घी और मसाले", icon: "🫙", sortOrder: 2 },
  { slug: "dairy-bread", name: "Dairy & Bread", nameHi: "दूध, दही और ब्रेड", icon: "🥛", sortOrder: 3 },
  { slug: "snacks", name: "Snacks & Namkeen", nameHi: "स्नैक्स और नमकीन", icon: "🍿", sortOrder: 4 },
  { slug: "beverages", name: "Tea, Coffee & Drinks", nameHi: "चाय, कॉफ़ी और पेय", icon: "🥤", sortOrder: 5, active: false },
  { slug: "sweets", name: "Sweets & Mithai", nameHi: "मिठाई", icon: "🍬", sortOrder: 6 },
  { slug: "restaurant", name: "Hot Snacks & Food", nameHi: "गरम नाश्ता और खाना", icon: "🥟", sortOrder: 7 },
  { slug: "personal-care", name: "Personal Care", nameHi: "पर्सनल केयर", icon: "🧴", sortOrder: 8, active: false },
  { slug: "household", name: "Cleaning & Household", nameHi: "सफ़ाई और घरेलू", icon: "🧹", sortOrder: 9, active: false },
  { slug: "fruits-vegetables", name: "Fruits & Vegetables", nameHi: "फल और सब्ज़ियाँ", icon: "🥦", sortOrder: 10 },
  { slug: "stationery", name: "Stationery", nameHi: "स्टेशनरी", icon: "✏️", sortOrder: 11, active: false },
  { slug: "bakery", name: "Bakery", nameHi: "बेकरी", icon: "🍞", sortOrder: 12 },
  { slug: "pharmacy-otc", name: "Health & Wellness (OTC)", nameHi: "स्वास्थ्य (बिना पर्चे)", icon: "💊", sortOrder: 13, restricted: true, active: false },
];

const SHOP_PHOTOS: Record<string, string> = {
  "laxmi-supermart": "/images/shops/laxmi-supermart.webp",
  "ramraja-super-mart": "/images/shops/ramraja-super-mart.webp",
  "modi-medical-store": "/images/shops/modi-medical-store.webp",
  "kaptan-mishthan-bhandar": "/images/shops/kaptan-mishthan-bhandar.webp",
  "bikaner-misthan-bhandar": "/images/shops/bikaner-misthan-bhandar.webp",
  "kaptan-dhaba": "/images/shops/kaptan-dhaba.webp",
  "shankar-mishthan-bhandar": "/images/shops/shankar-mishthan-bhandar.webp",
  "kherapati-phool-bhandar": "/images/shops/kherapati-phool-bhandar.webp",
  "aapna-kirana-store": "/images/shops/aapna-kirana-store.webp",
};

// Coordinates are approximate anchors derived from public listings / plus codes and must be
// re-pinned on the ground before activation.
const LEADS: {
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
  commissionBps: number;
  categories: string[];
}[] = [
  {
    slug: "laxmi-supermart",
    name: "Laxmi Supermart",
    nameHi: "लक्ष्मी सुपरमार्ट",
    type: "GROCERY",
    addressLine: "Jhansi–Mauranipur Highway, Tigela, Niwari, MP 472442",
    landmark: "Near TVS Agency",
    lat: 25.3565,
    lng: 78.7925,
    phone: "918120662855",
    zone: "Tigela",
    commissionBps: 700,
    categories: ["grocery-staples", "oil-masala", "dairy-bread", "snacks", "fruits-vegetables", "bakery"],
  },
  {
    slug: "ramraja-super-mart",
    name: "Ramraja Super Mart",
    nameHi: "रामराजा सुपर मार्ट",
    type: "GROCERY",
    addressLine: "Civil Line, Niwari, MP 472442",
    landmark: "Opposite Police Station",
    lat: 25.3522,
    lng: 78.8032,
    phone: "918109987708",
    zone: "Civil Line",
    commissionBps: 700,
    categories: ["grocery-staples", "oil-masala", "dairy-bread", "snacks", "fruits-vegetables", "bakery"],
  },
  {
    slug: "rimjhim-general-store",
    name: "Rimjhim General Store",
    nameHi: "रिमझिम जनरल स्टोर",
    type: "GENERAL",
    addressLine: "Niwari Road, Niwari, MP 472442 (Plus code 8RX2+Q56)",
    lat: 25.3495,
    lng: 78.8004,
    phone: "919893065145",
    zone: "Niwari Road",
    commissionBps: 800,
    categories: ["snacks", "bakery"],
  },
  {
    slug: "modi-medical-store",
    name: "Modi Medical Store",
    nameHi: "मोदी मेडिकल स्टोर",
    type: "PHARMACY",
    addressLine: "Kena, Niwari, MP 472442",
    lat: 25.3448,
    lng: 78.8081,
    phone: "916267289132",
    zone: "Kena",
    commissionBps: 600,
    categories: [],
  },
  {
    slug: "kaptan-mishthan-bhandar",
    name: "Kaptan Mishthan Bhandar & Samosa",
    nameHi: "कप्तान मिष्ठान भंडार एवं समोसा",
    type: "SWEETS",
    addressLine: "NH 39, Niwari, MP 472442",
    landmark: "Local landmark on the Niwari City Base Map",
    lat: 25.3598,
    lng: 78.7968,
    zone: "NH 39 corridor",
    commissionBps: 1000,
    categories: ["sweets", "restaurant"],
  },
  {
    // Public listing: Bikaner Misthan Bhandar / Maa Rani Bikaner Misthan Bhandar (Siddha Toriya).
    // Plus code 8RV3+XFC. Rajasthani-family sweets & dairy shop — cakes, pastries, ice cream, namkeen.
    // Hours ~6:30–22:00. Catalogue/phone must be re-verified with owner before go-live.
    slug: "bikaner-misthan-bhandar",
    name: "Bikaner Misthan Bhandar",
    nameHi: "बीकानेर मिष्ठान भंडार",
    type: "SWEETS",
    addressLine: "Niwari Road, Siddha Toriya, Niwari, MP 472442 (Plus code 8RV3+XFC)",
    landmark: "Siddha Toriya, Niwari Road",
    lat: 25.3449,
    lng: 78.8037,
    zone: "Siddha Toriya",
    commissionBps: 1000,
    categories: ["sweets", "snacks", "bakery", "dairy-bread", "restaurant"],
  },
  {
    // Public listing: Kaptan Dhaba, Niwari Bhata on Jhansi–Khajuraho highway.
    // Plus code 9QGG+VRR · phone +91 70000 63622 · open 24 hours. Distinct from Kaptan Mishthan Bhandar.
    slug: "kaptan-dhaba",
    name: "Kaptan Dhaba",
    nameHi: "कप्तान ढाबा",
    type: "RESTAURANT",
    addressLine: "Niwari Bhata, Jhansi–Khajuraho Highway, Niwari, MP 472442 (Plus code 9QGG+VRR)",
    landmark: "Highway roadside dhaba, Niwari Bhata",
    lat: 25.378,
    lng: 78.7776,
    phone: "917000063622",
    zone: "Niwari Bhata",
    commissionBps: 1000,
    categories: ["restaurant"],
  },
  {
    // Town mithai / snack shop listed near Niwari market (Shop No. 02, Rajani Kirana ke paas).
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
    commissionBps: 1000,
    categories: ["sweets", "restaurant", "snacks"],
  },
  {
    // Local supermarket listing, Kena · phone +91 97524 27268.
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
    commissionBps: 700,
    categories: ["grocery-staples", "oil-masala", "dairy-bread", "snacks"],
  },
  {
    // Kirana / general store listing in Tigela area · phone +91 78694 48243.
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
    commissionBps: 800,
    categories: ["grocery-staples", "oil-masala", "snacks"],
  },
];

const ZONES = [
  { name: "Civil Line", nameHi: "सिविल लाइन", lat: 25.3522, lng: 78.8032, note: "Anchor: Ramraja Super Mart" },
  { name: "Tigela", nameHi: "तिगेला", lat: 25.3565, lng: 78.7925, note: "Anchor: Laxmi Supermart" },
  { name: "Niwari Road", nameHi: "निवाड़ी रोड", lat: 25.3495, lng: 78.8004, note: "Anchor: Rimjhim General Store" },
  { name: "Kena", nameHi: "केना", lat: 25.3448, lng: 78.8081, note: "Anchor: Modi Medical Store" },
  { name: "NH 39 corridor", nameHi: "एनएच 39 कॉरिडोर", lat: 25.3598, lng: 78.7968, note: "Anchor: Kaptan Mishthan Bhandar" },
  { name: "Siddha Toriya", nameHi: "सिद्ध तोरिया", lat: 25.3449, lng: 78.8037, note: "Anchor: Bikaner Misthan Bhandar" },
  { name: "Niwari Bhata", nameHi: "निवाड़ी भटा", lat: 25.378, lng: 78.7776, note: "Anchor: Kaptan Dhaba" },
];

async function main() {
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await db.setting.upsert({ where: { key }, create: { key, value: value as object }, update: {} });
  }
  const brandRow = await db.setting.findUnique({ where: { key: "brand" } });
  const brandValue = {
    ...DEFAULT_SETTINGS.brand,
    ...((brandRow?.value as object | undefined) ?? {}),
    name: DEFAULT_SETTINGS.brand.name,
    nameHi: DEFAULT_SETTINGS.brand.nameHi,
    tagline: DEFAULT_SETTINGS.brand.tagline,
    taglineHi: DEFAULT_SETTINGS.brand.taglineHi,
    supportEmail: DEFAULT_SETTINGS.brand.supportEmail,
  };
  await db.setting.upsert({
    where: { key: "brand" },
    create: { key: "brand", value: brandValue as object },
    update: { value: brandValue as object },
  });
  const taxRow = await db.setting.findUnique({ where: { key: "tax" } });
  const taxPrev = (taxRow?.value as { invoicePrefix?: string } | undefined) ?? {};
  if (!taxPrev.invoicePrefix || taxPrev.invoicePrefix === "GZ") {
    const taxValue = { ...DEFAULT_SETTINGS.tax, ...taxPrev, invoicePrefix: DEFAULT_SETTINGS.tax.invoicePrefix };
    await db.setting.upsert({
      where: { key: "tax" },
      create: { key: "tax", value: taxValue as object },
      update: { value: taxValue as object },
    });
  }

  const town =
    (await db.town.findFirst({ where: { name: "Niwari" } })) ??
    (await db.town.create({
      data: { name: "Niwari", nameHi: "निवाड़ी", district: "Niwari", state: "Madhya Pradesh", pinCodes: ["472442"], centerLat: 25.3505, centerLng: 78.8005 },
    }));

  const zoneIds: Record<string, string> = {};
  for (const z of ZONES) {
    const existing = await db.serviceZone.findFirst({ where: { townId: town.id, name: z.name } });
    const zone =
      existing ??
      (await db.serviceZone.create({
        data: { townId: town.id, name: z.name, nameHi: z.nameHi, anchorNote: z.note, centerLat: z.lat, centerLng: z.lng, radiusKm: 1.5, active: false },
      }));
    zoneIds[z.name] = zone.id;
  }

  const catIds: Record<string, string> = {};
  for (const c of CATEGORIES) {
    const cat = await db.category.upsert({
      where: { slug: c.slug },
      create: c,
      update: { name: c.name, nameHi: c.nameHi, icon: c.icon, sortOrder: c.sortOrder, restricted: "restricted" in c ? Boolean(c.restricted) : false, active: "active" in c ? Boolean(c.active) : true },
    });
    catIds[c.slug] = cat.id;
  }

  for (const l of LEADS) {
    const exists = await db.shop.findUnique({ where: { slug: l.slug } });
    if (exists) continue;
    await db.shop.create({
      data: {
        slug: l.slug,
        name: l.name,
        nameHi: l.nameHi,
        type: l.type,
        townId: town.id,
        zoneId: zoneIds[l.zone],
        addressLine: l.addressLine,
        landmark: l.landmark,
        lat: l.lat,
        lng: l.lng,
        contactPhone: l.phone,
        publicListingNote: "From public business listing — owner, phone, hours and catalogue NOT yet verified.",
        status: "LEAD",
        commissionBps: l.commissionBps,
        openingHours: HOURS_TO_CONFIRM,
        categories: { create: l.categories.map((slug) => ({ categoryId: catIds[slug] })) },
      },
    });
  }

  // Storefront photos from the shops' public listings (Rimjhim has none yet — shows its type icon).
  for (const [slug, imageUrl] of Object.entries(SHOP_PHOTOS)) {
    await db.shop.updateMany({ where: { slug, imageUrl: null }, data: { imageUrl } });
  }

  const { normalizeIndianMobile } = await import("../src/lib/phone");
  const adminPhones = (process.env.ADMIN_PHONES ?? "")
    .split(/[,\s]+/)
    .map((p) => normalizeIndianMobile(p))
    .filter((p): p is string => Boolean(p));
  for (const phone of adminPhones) {
    await db.user.upsert({
      where: { phone },
      create: { phone, role: "ADMIN", name: "Super Admin" },
      update: { role: "ADMIN" },
    });
  }

  const { retireRemovedCategories } = await import("./retire-removed-categories");
  await retireRemovedCategories(db);

  console.log(`Seeded: town ${town.name}, ${ZONES.length} zones (inactive), ${CATEGORIES.length} categories, ${LEADS.length} shop leads, ${adminPhones.length} admin(s).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
