"use client";

import { useSyncExternalStore } from "react";

/** Minimal Google Maps typings (avoid @types/google.maps install friction). */
export type GLatLng = { lat: number; lng: number };

export type GMaps = {
  Map: new (el: HTMLElement, opts: Record<string, unknown>) => GMap;
  Marker: new (opts: Record<string, unknown>) => GMarker;
  Polyline: new (opts: Record<string, unknown>) => GPolyline;
  importLibrary: (name: "routes") => Promise<{
    Route: { computeRoutes: (req: Record<string, unknown>) => Promise<{ routes?: { path?: GLatLng[]; distanceMeters?: number; durationMillis?: number }[] }> };
  }>;
  Size: new (width: number, height: number) => unknown;
  Point: new (x: number, y: number) => unknown;
  LatLngBounds: new () => { extend: (p: GLatLng) => void };
  SymbolPath: { CIRCLE: unknown };
  MapTypeControlStyle: { DROPDOWN_MENU: unknown; HORIZONTAL_BAR: unknown };
  ControlPosition: { TOP_LEFT: unknown; TOP_RIGHT: unknown; RIGHT_TOP: unknown; BOTTOM_RIGHT: unknown };
  event: {
    addListener: (t: unknown, name: string, fn: (...args: unknown[]) => void) => unknown;
    removeListener: (l: unknown) => void;
    trigger: (t: unknown, name: string, ...args: unknown[]) => void;
  };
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
  setIcon: (icon: unknown) => void;
  getPosition: () => { lat: () => number; lng: () => number } | null;
  setDraggable: (d: boolean) => void;
};

export type GPolyline = {
  setMap: (m: GMap | null) => void;
  setOptions: (o: Record<string, unknown>) => void;
};

declare global {
  interface Window {
    google?: { maps: GMaps };
    /** Google calls this when it rejects the key (wrong key, website not allowed, API not enabled). */
    gm_authFailure?: () => void;
    __gzGmapsPromise?: Promise<GMaps>;
  }
}

/** Browser key for Maps JavaScript API + Routes API. Empty = Leaflet fallback. */
export function googleMapsBrowserKey(): string {
  return (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "").trim();
}

let failed = false;
const failureListeners = new Set<() => void>();

/** Switches every map on the page to the free map, so a key problem never leaves a blank box. */
export function reportGoogleMapsFailure(reason: unknown) {
  if (failed) return;
  failed = true;
  console.error("[maps] Google Maps unavailable, using the free map instead.", reason);
  failureListeners.forEach((listener) => listener());
}

/** True when a key is set and Google has not rejected it. */
export function useGoogleMapsAvailable() {
  const hasFailed = useSyncExternalStore(
    (listener) => {
      failureListeners.add(listener);
      return () => failureListeners.delete(listener);
    },
    () => failed,
    () => false,
  );
  return Boolean(googleMapsBrowserKey()) && !hasFailed;
}

/** Driving route from the Routes API. Null when Google has no route or the API is not enabled. */
export async function fetchGoogleRoute(gmaps: GMaps, from: GLatLng, to: GLatLng) {
  try {
    const { Route } = await gmaps.importLibrary("routes");
    const { routes } = await Route.computeRoutes({
      origin: from,
      destination: to,
      travelMode: "DRIVING",
      fields: ["path", "distanceMeters", "durationMillis"],
    });
    const route = routes?.[0];
    if (!route?.path?.length) return null;
    return {
      path: route.path.map((p) => [p.lat, p.lng] as [number, number]),
      distanceKm: (route.distanceMeters ?? 0) / 1000,
      durationMin: Math.max(1, Math.round((route.durationMillis ?? 0) / 60_000)),
    };
  } catch (e) {
    console.error("[maps] Google route failed — is the Routes API enabled for this key?", e);
    return null;
  }
}

/** Load the Maps JS API once. */
export function loadGoogleMaps(apiKey: string): Promise<GMaps> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (window.__gzGmapsPromise) return window.__gzGmapsPromise;

  window.gm_authFailure = () => reportGoogleMapsFailure("Google rejected the API key");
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
