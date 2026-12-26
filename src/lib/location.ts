export const LOC_COOKIE = "gz_loc";
export type SavedLocation = { lat: number; lng: number; label: string };

const RETIRED_ZONE_LABELS = new Set(
  ["Civil Line", "सिविल लाइन", "Tigela", "तिगेला", "Niwari Road", "निवाड़ी रोड", "Kena", "केना", "NH 39 corridor", "एनएच 39 कॉरिडोर", "Niwari Bhata", "निवाड़ी भटा", "Jayora Mora", "ज्योरा मौरा"].map((name) => `${name}, Niwari`),
);

export function parseLocation(raw: string | undefined): SavedLocation | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(decodeURIComponent(raw));
    if (RETIRED_ZONE_LABELS.has(String(v.label ?? ""))) return null;
    if (typeof v.lat === "number" && typeof v.lng === "number") return { lat: v.lat, lng: v.lng, label: String(v.label ?? "").slice(0, 60) };
  } catch {}
  return null;
}

export function setLocationCookie(loc: SavedLocation) {
  document.cookie = `${LOC_COOKIE}=${encodeURIComponent(JSON.stringify(loc))}; path=/; max-age=31536000; samesite=lax`;
}
