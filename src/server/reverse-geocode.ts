import "server-only";
import { isCoarsePlace, placeFromGoogleResult, placeFromNominatim, withNearbyPlace, type PlaceDetails } from "@/lib/place-from-geocode";

const cache = new Map<string, { at: number; place: PlaceDetails }>();
const CACHE_MS = 10 * 60_000;
const NEARBY_METRES = 300;

let nominatimChain = Promise.resolve();
let nominatimAt = 0;

function mapsKey() {
  return (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "").trim();
}

function metresBetween(lat1: number, lng1: number, lat2: number, lng2: number) {
  const toRad = (n: number) => (n * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

async function nominatimGet(url: URL) {
  const run = nominatimChain.then(async () => {
    const wait = Math.max(0, 1100 - (Date.now() - nominatimAt));
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    nominatimAt = Date.now();
    return fetch(url, {
      cache: "no-store",
      headers: { "User-Agent": "DwaarTak/1.0 (https://dwaartak.in; location lookup)" },
    });
  });
  nominatimChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function fromGoogle(lat: number, lng: number, lang: "en" | "hi"): Promise<PlaceDetails | null> {
  const key = mapsKey();
  if (!key) return null;
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("latlng", `${lat},${lng}`);
  url.searchParams.set("key", key);
  url.searchParams.set("language", lang);
  url.searchParams.set("region", "in");
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return null;
  const body = (await res.json()) as { status?: string; results?: { formatted_address?: string; address_components?: { long_name?: string; types?: string[] }[] }[] };
  if (body.status !== "OK" || !body.results?.[0]) return null;
  return placeFromGoogleResult(body.results[0]);
}

async function nominatimReverse(lat: number, lng: number, lang: "en" | "hi", layer: string) {
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("lat", String(lat));
  url.searchParams.set("lon", String(lng));
  url.searchParams.set("zoom", "18");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("layer", layer);
  url.searchParams.set("accept-language", lang);
  const res = await nominatimGet(url);
  if (!res.ok) return null;
  return (await res.json()) as { display_name?: string; name?: string; lat?: string; lon?: string; address?: Record<string, string>; error?: string };
}

async function fromNominatim(lat: number, lng: number, lang: "en" | "hi"): Promise<PlaceDetails | null> {
  const addressHit = await nominatimReverse(lat, lng, lang, "address");
  let place = addressHit && !addressHit.error ? placeFromNominatim(addressHit) : null;
  const needNearby = isCoarsePlace(place) || !place?.nearby;
  if (!needNearby) return place;
  const poiHit = await nominatimReverse(lat, lng, lang, "poi");
  if (!poiHit || poiHit.error) return place;
  const poiName = poiHit.name || poiHit.address?.amenity || poiHit.address?.shop;
  const poiLat = Number(poiHit.lat);
  const poiLng = Number(poiHit.lon);
  const metres = Number.isFinite(poiLat) && Number.isFinite(poiLng) ? metresBetween(lat, lng, poiLat, poiLng) : undefined;
  if (!poiName || (metres != null && metres > NEARBY_METRES)) return place;
  if (!place) place = placeFromNominatim(poiHit);
  return place ? withNearbyPlace(place, poiName, metres) : null;
}

/** Turn GPS coordinates into a readable place. Google first, then OpenStreetMap, including a nearby landmark when the street address is thin. */
export async function reverseGeocode(lat: number, lng: number, lang: "en" | "hi" = "en"): Promise<PlaceDetails | null> {
  const key = `${lat.toFixed(5)},${lng.toFixed(5)},${lang}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.place;
  let place: PlaceDetails | null = null;
  try {
    place = await fromGoogle(lat, lng, lang);
  } catch {
    place = null;
  }
  if (!place || isCoarsePlace(place)) {
    try {
      const osm = await fromNominatim(lat, lng, lang);
      if (osm && (!place || isCoarsePlace(place) || osm.nearby || osm.road)) place = osm;
    } catch {
      // Keep a coarse Google result if OSM is unavailable.
    }
  }
  if (place) cache.set(key, { at: Date.now(), place });
  return place;
}
