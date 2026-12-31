export const LOC_COOKIE = "gz_loc";
export type SavedLocation = {
  lat: number;
  lng: number;
  label: string;
  formatted?: string;
  house?: string;
  locality?: string;
  road?: string;
  nearby?: string;
  city?: string;
  district?: string;
  state?: string;
  pinCode?: string;
};

const RETIRED_ZONE_LABELS = new Set(
  [
    "Civil Line", "सिविल लाइन", "Tigela", "तिगेला", "Niwari Road", "निवाड़ी रोड", "Kena", "केना", "NH 39 corridor", "एनएच 39 कॉरिडोर", "Niwari Bhata", "निवाड़ी भटा", "Jayora Mora", "ज्योरा मौरा",
    "Police Colony (Police Line)", "पुलिस कॉलोनी (पुलिस लाइन)",
    "Tulsipuram", "तुलसीपुरम",
    "Nai Basti (New Basti)", "नई बस्ती",
    "Siddha Toriya", "सिद्ध तोरिया",
    "Tila & Niwari Bhata", "टिला और निवाड़ी भटा",
    "Niwari Bypass Road", "निवाड़ी बाईपास रोड",
    "Talpura Mohalla", "तालपुरा मोहल्ला",
    "Dangyana Mohalla", "डंगयाना मोहल्ला",
    "Khare Mohalla", "खरे मोहल्ला",
    "Kanchanpura Mohalla", "कंचनपुरा मोहल्ला",
    "Satti Mohalla", "सत्ती मोहल्ला",
    "Dubey Chowk Mohalla", "दुबे चौक मोहल्ला",
    "Chhota Bazar & Main Market", "छोटा बाज़ार और मुख्य बाज़ार",
    "Kachhipura & Niwari Mata", "कछीपुरा और निवाड़ी माता",
  ].map((name) => `${name}, Niwari`),
);

function clip(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return text ? text.slice(0, max) : undefined;
}

export function parseLocation(raw: string | undefined): SavedLocation | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(decodeURIComponent(raw));
    if (RETIRED_ZONE_LABELS.has(String(v.label ?? ""))) return null;
    if (typeof v.lat === "number" && typeof v.lng === "number") {
      return {
        lat: v.lat,
        lng: v.lng,
        label: String(v.label ?? "").slice(0, 80),
        formatted: clip(v.formatted, 240),
        house: clip(v.house, 80),
        locality: clip(v.locality, 120),
        road: clip(v.road, 120),
        nearby: clip(v.nearby, 120),
        city: clip(v.city, 120),
        district: clip(v.district, 120),
        state: clip(v.state, 120),
        pinCode: clip(v.pinCode, 12),
      };
    }
  } catch {}
  return null;
}

export function setLocationCookie(loc: SavedLocation) {
  document.cookie = `${LOC_COOKIE}=${encodeURIComponent(JSON.stringify(loc))}; path=/; max-age=31536000; samesite=lax`;
}

export function readLocationCookie(): SavedLocation | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${LOC_COOKIE}=([^;]*)`));
  return parseLocation(match?.[1]);
}

export function locationFromPlace(lat: number, lng: number, place: Partial<SavedLocation> | null | undefined, fallbackLabel: string): SavedLocation {
  return {
    lat,
    lng,
    label: clip(place?.label, 80) || fallbackLabel,
    formatted: clip(place?.formatted, 240),
    house: clip(place?.house, 80),
    locality: clip(place?.locality, 120),
    road: clip(place?.road, 120),
    nearby: clip(place?.nearby, 120),
    city: clip(place?.city, 120),
    district: clip(place?.district, 120),
    state: clip(place?.state, 120),
    pinCode: clip(place?.pinCode, 12),
  };
}

export function needsPlaceRefresh(loc: SavedLocation | null | undefined) {
  return Boolean(loc && !loc.house && !loc.road && !loc.locality && !loc.nearby);
}

/** Ask the server for the street address of a GPS pin. Falls back to the generic current-location label. */
export async function resolveCurrentPlace(lat: number, lng: number, fallbackLabel: string): Promise<SavedLocation> {
  try {
    const res = await fetch(`/api/location/reverse?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`);
    if (res.ok) {
      const body = (await res.json()) as Partial<SavedLocation> & { ok?: boolean };
      return locationFromPlace(lat, lng, body, fallbackLabel);
    }
  } catch {}
  return { lat, lng, label: fallbackLabel };
}
