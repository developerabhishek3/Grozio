export type PlaceDetails = {
  label: string;
  formatted: string;
  house?: string;
  locality?: string;
  road?: string;
  nearby?: string;
  city?: string;
  district?: string;
  state?: string;
  pinCode?: string;
};

type AddressPart = { long_name?: string; short_name?: string; types?: string[] };

function clip(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return text ? text.slice(0, max) : undefined;
}

function firstOf(parts: AddressPart[], types: string[]): string | undefined {
  for (const type of types) {
    const hit = parts.find((part) => part.types?.includes(type));
    const name = clip(hit?.long_name, 120);
    if (name) return name;
  }
  return undefined;
}

function shortLabel(place: Omit<PlaceDetails, "label">): string {
  if (place.locality) return place.locality;
  if (place.road) return place.road;
  if (place.nearby) return `Near ${place.nearby}`;
  return place.city || place.formatted.split(",")[0]?.trim() || place.formatted;
}

export function isCoarsePlace(place: PlaceDetails | null | undefined): boolean {
  return !place?.house && !place?.road && !place?.locality && !place?.nearby;
}

/** Prefer a nearby named place when the street address is only town-level. */
export function withNearbyPlace(place: PlaceDetails, nearbyName: string | undefined, metres?: number): PlaceDetails {
  const nearby = clip(nearbyName, 120);
  if (!nearby) return { ...place, label: shortLabel(place).slice(0, 80) };
  const nearText = metres != null && metres > 40 ? `Near ${nearby}` : nearby;
  const formatted = [nearText, place.road && place.road !== nearby ? place.road : null, place.locality, place.city, place.state, place.pinCode]
    .filter(Boolean)
    .join(", ")
    .slice(0, 240);
  const next = { ...place, nearby, formatted: formatted || place.formatted };
  return { ...next, label: shortLabel(next).slice(0, 80) };
}

/** Map a Google Geocoding result into the fields we store for the customer. */
export function placeFromGoogleResult(result: { formatted_address?: string; address_components?: AddressPart[] } | null | undefined): PlaceDetails | null {
  if (!result?.formatted_address) return null;
  const parts = result.address_components ?? [];
  const formatted = clip(result.formatted_address, 240);
  if (!formatted) return null;
  const details = {
    formatted,
    house: firstOf(parts, ["street_number", "premise", "subpremise"]),
    locality: firstOf(parts, ["neighborhood", "sublocality_level_1", "sublocality", "sublocality_level_2"]),
    road: firstOf(parts, ["route"]),
    city: firstOf(parts, ["locality", "administrative_area_level_3", "postal_town"]),
    district: firstOf(parts, ["administrative_area_level_2"]),
    state: firstOf(parts, ["administrative_area_level_1"]),
    pinCode: firstOf(parts, ["postal_code"]),
  };
  return { ...details, label: shortLabel(details).slice(0, 80) };
}

type NominatimAddress = {
  house_number?: string;
  road?: string;
  neighbourhood?: string;
  suburb?: string;
  village?: string;
  hamlet?: string;
  town?: string;
  city?: string;
  county?: string;
  state_district?: string;
  state?: string;
  postcode?: string;
  amenity?: string;
  shop?: string;
};

/** Map an OpenStreetMap Nominatim reverse payload into the same place fields. */
export function placeFromNominatim(payload: { display_name?: string; name?: string; address?: NominatimAddress } | null | undefined): PlaceDetails | null {
  const formatted = clip(payload?.display_name, 240);
  if (!formatted) return null;
  const address = payload?.address ?? {};
  const details = {
    formatted,
    house: clip(address.house_number, 80),
    locality: clip(address.neighbourhood, 120) || clip(address.suburb, 120) || clip(address.hamlet, 120) || clip(address.village, 120),
    road: clip(address.road, 120),
    nearby: clip(address.amenity, 120) || clip(address.shop, 120),
    city: clip(address.town, 120) || clip(address.city, 120) || clip(address.village, 120),
    district: clip(address.state_district, 120) || clip(address.county, 120),
    state: clip(address.state, 120),
    pinCode: clip(address.postcode, 12),
  };
  return { ...details, label: shortLabel(details).slice(0, 80) };
}
