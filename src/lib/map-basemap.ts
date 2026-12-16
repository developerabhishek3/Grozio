/**
 * Free Leaflet basemaps (used when NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is unset).
 * Prefer Google Maps for production (Zomato/Blinkit-style) — see `@/lib/google-maps`.
 */
export function addStreetBasemap(L: typeof import("leaflet"), map: import("leaflet").Map) {
  return L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    subdomains: ["a", "b", "c"],
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
}

export function addSatelliteBasemap(L: typeof import("leaflet"), map: import("leaflet").Map) {
  const imagery = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
    maxZoom: 19,
    maxNativeZoom: 19,
    attribution: "Tiles &copy; Esri — Earthstar Geographics",
  }).addTo(map);
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}", {
    maxZoom: 19,
    opacity: 0.9,
  }).addTo(map);
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", {
    maxZoom: 19,
    opacity: 0.9,
  }).addTo(map);
  return imagery;
}
