/**
 * Free Leaflet basemaps (used when NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is unset).
 * Prefer Google Maps for production (Zomato/Blinkit-style) — see `@/lib/google-maps`.
 */
export function leafletMapOptions(kind: "picker" | "track"): import("leaflet").MapOptions {
  const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  return {
    zoomControl: false,
    attributionControl: true,
    scrollWheelZoom: !coarse,
    dragging: kind === "picker" ? true : !coarse,
    touchZoom: true,
    tapTolerance: 20,
    bounceAtZoomLimits: false,
    inertia: true,
  };
}

/** On phones, keep one-finger page scroll over tracking maps; two fingers pan the map. */
export function bindCoarseMapPan(map: import("leaflet").Map) {
  if (typeof window === "undefined" || !window.matchMedia("(pointer: coarse)").matches) return () => {};
  const el = map.getContainer();
  const onStart = (e: TouchEvent) => {
    if (e.touches.length >= 2) map.dragging.enable();
  };
  const onEnd = (e: TouchEvent) => {
    if (e.touches.length < 2) map.dragging.disable();
  };
  el.addEventListener("touchstart", onStart, { passive: true });
  el.addEventListener("touchend", onEnd, { passive: true });
  el.addEventListener("touchcancel", onEnd, { passive: true });
  return () => {
    el.removeEventListener("touchstart", onStart);
    el.removeEventListener("touchend", onEnd);
    el.removeEventListener("touchcancel", onEnd);
  };
}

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
