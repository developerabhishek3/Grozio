"use client";

/** Minimal Google Maps typings (avoid @types/google.maps install friction). */
export type GLatLng = { lat: number; lng: number };

export type GMaps = {
  Map: new (el: HTMLElement, opts: Record<string, unknown>) => GMap;
  Marker: new (opts: Record<string, unknown>) => GMarker;
  DirectionsService: new () => {
    route: (req: Record<string, unknown>, cb: (result: GDirectionsResult | null, status: string) => void) => void;
  };
  DirectionsRenderer: new (opts: Record<string, unknown>) => GDirectionsRenderer;
  LatLngBounds: new () => { extend: (p: GLatLng) => void };
  TravelMode: { DRIVING: string };
  SymbolPath: { CIRCLE: unknown };
  MapTypeControlStyle: { DROPDOWN_MENU: unknown; HORIZONTAL_BAR: unknown };
  ControlPosition: { TOP_LEFT: unknown; TOP_RIGHT: unknown; RIGHT_TOP: unknown; BOTTOM_RIGHT: unknown };
  event: { addListener: (t: unknown, name: string, fn: (...args: unknown[]) => void) => unknown; removeListener: (l: unknown) => void };
};

export type GMap = {
  fitBounds: (b: unknown, padding?: number | Record<string, number>) => void;
  panTo: (p: GLatLng) => void;
  setCenter: (p: GLatLng) => void;
  setZoom: (z: number) => void;
  setMapTypeId: (id: string) => void;
  getZoom: () => number | undefined;
};

export type GMarker = {
  setMap: (m: GMap | null) => void;
  setPosition: (p: GLatLng) => void;
  getPosition: () => { lat: () => number; lng: () => number } | null;
  setDraggable: (d: boolean) => void;
};

export type GDirectionsRenderer = {
  setMap: (m: GMap | null) => void;
  setDirections: (r: GDirectionsResult) => void;
  setOptions: (o: Record<string, unknown>) => void;
};

export type GDirectionsResult = {
  routes: { legs: { distance?: { value: number; text?: string }; duration?: { value: number; text?: string } }[] }[];
};

declare global {
  interface Window {
    google?: { maps: GMaps };
    __gzGmapsPromise?: Promise<GMaps>;
  }
}

/** Browser key for Maps JavaScript API (+ Directions). Empty = Leaflet fallback. */
export function googleMapsBrowserKey(): string {
  return (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "").trim();
}

/** Load Maps JS API once (roadmap + Directions for Zomato-style tracking). */
export function loadGoogleMaps(apiKey: string): Promise<GMaps> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (window.__gzGmapsPromise) return window.__gzGmapsPromise;

  window.__gzGmapsPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-gz-gmaps]");
    if (existing) {
      existing.addEventListener("load", () => {
        if (window.google?.maps) resolve(window.google.maps);
        else reject(new Error("Google Maps missing after load"));
      });
      existing.addEventListener("error", () => reject(new Error("Google Maps failed to load")));
      return;
    }
    const s = document.createElement("script");
    s.dataset.gzGmaps = "1";
    s.async = true;
    s.defer = true;
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&libraries=geometry`;
    s.onload = () => {
      if (!window.google?.maps) reject(new Error("Google Maps missing after load"));
      else resolve(window.google.maps);
    };
    s.onerror = () => reject(new Error("Google Maps script error — check API key / billing"));
    document.head.appendChild(s);
  });

  return window.__gzGmapsPromise;
}
