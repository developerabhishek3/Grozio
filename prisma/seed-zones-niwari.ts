/**
 * Replaces Niwari delivery zones with the current list of colonies and neighbourhoods.
 * Shops are reassigned; shops and customer addresses are preserved.
 *
 * Most localities have no published map coordinates. Their centre points are approximate
 * and can be refined in Admin > Zones.
 *
 *   npx tsx prisma/seed-zones-niwari.ts
 */
import { PrismaClient, type Prisma } from "@prisma/client";

export const NIWARI_ZONES = [
  { name: "Police Colony (Police Line)", nameHi: "पुलिस कॉलोनी (पुलिस लाइन)", lat: 25.362, lng: 78.8045, radiusKm: 2.5, note: "Located toward the Tila side of town, housing police quarters and nearby residential layouts." },
  { name: "Tulsipuram", nameHi: "तुलसीपुरम", lat: 25.3518, lng: 78.802, radiusKm: 2.5, note: "A developing residential and commercial belt in Ward 7 along the Jhansi–Khajuraho Highway opposite the Police Station." },
  { name: "Nai Basti (New Basti)", nameHi: "नई बस्ती", lat: 25.3468, lng: 78.8025, radiusKm: 2.5, note: "Located in Ward 10 near the Niwari Road and Collectorate stretch." },
  { name: "Siddha Toriya", nameHi: "सिद्ध तोरिया", lat: 25.3449, lng: 78.8037, radiusKm: 2.5, note: "The administrative hub area along Niwari Road containing the Collectorate, Janpad Panchayat, and surrounding residential pockets." },
  { name: "Tila & Niwari Bhata", nameHi: "टिला और निवाड़ी भटा", lat: 25.3789, lng: 78.7928, radiusKm: 3.5, note: "Outer residential settlements bordering the main town limits." },
  { name: "Niwari Bypass Road", nameHi: "निवाड़ी बाईपास रोड", lat: 25.3598, lng: 78.7968, radiusKm: 3, note: "The main highway stretch carrying newer roadside colonies, warehouses, and commercial establishments." },
  { name: "Talpura Mohalla", nameHi: "तालपुरा मोहल्ला", lat: 25.3528, lng: 78.7988, radiusKm: 2.5, note: "One of the core residential neighborhoods inside old Niwari town." },
  { name: "Dangyana Mohalla", nameHi: "डंगयाना मोहल्ला", lat: 25.3498, lng: 78.8041, radiusKm: 2.5, note: "A major inner-town locality primarily mapped under Ward 11 (Ram Raja Ward)." },
  { name: "Khare Mohalla", nameHi: "खरे मोहल्ला", lat: 25.3512, lng: 78.8055, radiusKm: 2.5, note: "Located along the Main Road stretch inside Ward 12 (Shivaji Ward)." },
  { name: "Kanchanpura Mohalla", nameHi: "कंचनपुरा मोहल्ला", lat: 25.3485, lng: 78.7985, radiusKm: 2.5, note: "A residential pocket falling under Ward 5 (Bhagat Singh Ward)." },
  { name: "Satti Mohalla", nameHi: "सत्ती मोहल्ला", lat: 25.3475, lng: 78.806, radiusKm: 2.5, note: "Situated near the Mukti Dham area in Ward 1 (Satti Ward)." },
  { name: "Dubey Chowk Mohalla", nameHi: "दुबे चौक मोहल्ला", lat: 25.353, lng: 78.8005, radiusKm: 2.5, note: "A central neighborhood landmark in the older part of town." },
  { name: "Chhota Bazar & Main Market", nameHi: "छोटा बाज़ार और मुख्य बाज़ार", lat: 25.3505, lng: 78.8005, radiusKm: 2.5, note: "The primary commercial hub around Ward 9 and Niwari Road." },
  { name: "Kachhipura & Niwari Mata", nameHi: "कछीपुरा और निवाड़ी माता", lat: 25.3545, lng: 78.807, radiusKm: 2.5, note: "Smaller traditional localities and border pockets within the 472442 town limit." },
];

export const LEGACY_ZONE_MAP: Record<string, string> = {
  "Civil Line": "Tulsipuram",
  "Tigela": "Niwari Bypass Road",
  "Niwari Road": "Chhota Bazar & Main Market",
  "Kena": "Siddha Toriya",
  "NH 39 corridor": "Niwari Bypass Road",
  "Niwari Bhata": "Tila & Niwari Bhata",
};

const SHOP_ZONES: Record<string, string> = {
  "laxmi-supermart": "Niwari Bypass Road",
  "ramraja-super-mart": "Tulsipuram",
  "rimjhim-general-store": "Chhota Bazar & Main Market",
  "modi-medical-store": "Siddha Toriya",
  "kaptan-mishthan-bhandar": "Niwari Bypass Road",
  "bikaner-misthan-bhandar": "Siddha Toriya",
  "kaptan-dhaba": "Tila & Niwari Bhata",
  "shankar-mishthan-bhandar": "Chhota Bazar & Main Market",
  "kherapati-phool-bhandar": "Chhota Bazar & Main Market",
  "aapna-kirana-store": "Police Colony (Police Line)",
  "orchha-kitchen-cafe": "Tulsipuram",
  "preeti-chat-bhandar": "Kanchanpura Mohalla",
  "royal-fast-food-niwari": "Tulsipuram",
  "avadh-foods-niwari": "Niwari Bypass Road",
  "indiana-restaurant-niwari": "Chhota Bazar & Main Market",
  "bhola-restaurant-niwari": "Chhota Bazar & Main Market",
  "bundeli-restaurant-niwari": "Talpura Mohalla",
  "cafe-no-mads-niwari": "Khare Mohalla",
  "niwari-bakery-house": "Chhota Bazar & Main Market",
  "deepak-dhaba": "Chhota Bazar & Main Market",
  "niwari-chopati": "Chhota Bazar & Main Market",
  "niwari-meetup-place": "Chhota Bazar & Main Market",
};

function nearestZone(lat: number, lng: number) {
  return [...NIWARI_ZONES].sort(
    (a, b) =>
      Math.hypot(a.lat - lat, (a.lng - lng) * 0.9) -
      Math.hypot(b.lat - lat, (b.lng - lng) * 0.9),
  )[0]!.name;
}

function isOutsideTown(lat: number, lng: number) {
  return Math.hypot(lat - 25.3505, (lng - 78.8005) * 0.9) * 111 > 20;
}

export async function replaceNiwariZones(
  db: PrismaClient,
  townId: string,
  options: { activate?: boolean; preserveActive?: boolean } = {},
) {
  return db.$transaction(async (tx: Prisma.TransactionClient) => {
    const existing = await tx.serviceZone.findMany({ where: { townId } });
    const ids: Record<string, string> = {};

    for (const z of NIWARI_ZONES) {
      const current =
        existing.find((e) => e.name === z.name) ??
        (z.name === "Tila & Niwari Bhata" ? existing.find((e) => e.name === "Niwari Bhata") : undefined);
      const data = {
        name: z.name,
        nameHi: z.nameHi,
        anchorNote: z.note,
        centerLat: z.lat,
        centerLng: z.lng,
        radiusKm: z.radiusKm,
      };
      if (current) {
        const saved = await tx.serviceZone.update({
          where: { id: current.id },
          data: { ...data, ...(options.preserveActive ? {} : { active: options.activate ?? true }) },
        });
        ids[z.name] = saved.id;
      } else {
        const saved = await tx.serviceZone.create({
          data: { townId, ...data, active: options.preserveActive ? existing.some((e) => e.active) : options.activate ?? true },
        });
        ids[z.name] = saved.id;
      }
    }

    const oldIds = existing.filter((e) => !Object.values(ids).includes(e.id)).map((e) => e.id);
    const shops = await tx.shop.findMany({ where: { townId } });
    const newIds = new Set(Object.values(ids));
    for (const shop of shops) {
      if (shop.zoneId && newIds.has(shop.zoneId) && !SHOP_ZONES[shop.slug]) continue;
      // Leave previously unassigned shops alone unless they are known seeded shops.
      if (!shop.zoneId && !SHOP_ZONES[shop.slug]) continue;
      const zoneName = isOutsideTown(shop.lat, shop.lng)
        ? null
        : SHOP_ZONES[shop.slug] ?? nearestZone(shop.lat, shop.lng);
      const zoneId = zoneName ? ids[zoneName]! : null;
      if (shop.zoneId !== zoneId) {
        await tx.shop.update({ where: { id: shop.id }, data: { zoneId } });
      }
    }

    if (oldIds.length) {
      await tx.serviceZone.deleteMany({ where: { townId, id: { in: oldIds } } });
    }
    for (const [legacy, current] of Object.entries(LEGACY_ZONE_MAP)) ids[legacy] = ids[current]!;
    return ids;
  });
}

/** Resolve a seed's zone without recreating a retired zone. */
export async function resolveNiwariZone(db: PrismaClient, townId: string, name: string) {
  const target = LEGACY_ZONE_MAP[name] ?? name;
  const definition = NIWARI_ZONES.find((z) => z.name === target);
  if (!definition) throw new Error(`Unknown Niwari zone: ${name}`);
  const existing = await db.serviceZone.findFirst({ where: { townId, name: target } });
  if (existing) {
    return existing.active ? existing : db.serviceZone.update({ where: { id: existing.id }, data: { active: true } });
  }
  return db.serviceZone.create({
    data: {
      townId,
      name: definition.name,
      nameHi: definition.nameHi,
      anchorNote: definition.note,
      centerLat: definition.lat,
      centerLng: definition.lng,
      radiusKm: definition.radiusKm,
      active: true,
    },
  });
}

export function zoneForSeedShop(slug: string, fallback: string) {
  return SHOP_ZONES[slug] ?? LEGACY_ZONE_MAP[fallback] ?? fallback;
}

if (process.argv[1]?.includes("seed-zones-niwari")) {
  const db = new PrismaClient();
  (async () => {
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_TEST_PROVIDERS !== "true") {
      throw new Error("seed-zones-niwari is disabled in production");
    }
    const town = await db.town.findFirst({ where: { name: "Niwari" } });
    if (!town) throw new Error("Run npm run db:seed first (Niwari town missing)");
    await replaceNiwariZones(db, town.id, { activate: true });
    console.log(`Niwari zones replaced: ${NIWARI_ZONES.length} active zones.`);
  })()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => db.$disconnect());
}
