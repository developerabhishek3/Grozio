"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import "leaflet/dist/leaflet.css";
import type { Map as LMap, Marker as LMarker, Polyline } from "leaflet";
import { useI18n } from "@/components/providers";
import { addSatelliteBasemap, addStreetBasemap, bindCoarseMapPan, leafletMapOptions } from "@/lib/map-basemap";
import {
  googleMapsBrowserKey,
  loadGoogleMaps,
  type GDirectionsRenderer,
  type GMap,
  type GMarker,
} from "@/lib/google-maps";
import { haversineKm } from "@/lib/geo";
import { cn } from "@/components/ui";

type TrackPayload = {
  ok: boolean;
  status?: string;
  phase?: "to_shop" | "to_customer" | "idle";
  shop?: { lat: number; lng: number; name: string; nameHi: string | null };
  drop?: { lat: number; lng: number };
  rider?: { name: string; lat: number | null; lng: number | null; lastSeenAt: string | null } | null;
  updatedAt?: string;
};

type Pin = { lat: number; lng: number; label: string; color: string; key: string };
type RouteInfo = { distanceKm: number; durationMin: number };

const POLL_MS = 5_000;

export type LiveTrackingMapProps = {
  orderId: string;
  height?: number;
  className?: string;
  initial?: {
    status: string;
    shop: { lat: number; lng: number; name: string; nameHi?: string | null };
    drop: { lat: number; lng: number };
    rider?: { name: string; lat: number | null; lng: number | null; lastSeenAt?: string | null } | null;
  };
};

function pinHtml(color: string, label: string) {
  return `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);filter:drop-shadow(0 3px 8px rgba(0,0,0,.35));pointer-events:none">
    <svg width="42" height="54" viewBox="0 0 36 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M18 0C8.06 0 0 8.06 0 18c0 13.5 18 30 18 30s18-16.5 18-30C36 8.06 27.94 0 18 0z" fill="${color}"/>
      <circle cx="18" cy="18" r="7.5" fill="#fff"/>
    </svg>
    <span style="margin-top:-8px;padding:4px 9px;border-radius:999px;background:#111;color:#fff;font:700 11px/1.2 system-ui,sans-serif;white-space:nowrap;border:2px solid #fff">${label}</span>
  </div>`;
}

async function fetchOsrmRoute(from: { lat: number; lng: number }, to: { lat: number; lng: number }): Promise<(RouteInfo & { path: [number, number][] }) | null> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let res: Response;
    try {
      res = await fetch(url, { signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) return null;
    const data = (await res.json()) as {
      routes?: { distance?: number; duration?: number; geometry?: { coordinates?: [number, number][] } }[];
    };
    const route = data.routes?.[0];
    const coords = route?.geometry?.coordinates;
    if (!route || !coords?.length) return null;
    return {
      path: coords.map(([lng, lat]) => [lat, lng] as [number, number]),
      distanceKm: (route.distance ?? 0) / 1000,
      durationMin: Math.max(1, Math.round((route.duration ?? 0) / 60)),
    };
  } catch {
    return null;
  }
}

function routeEndpoints(data: TrackPayload): { from: { lat: number; lng: number }; to: { lat: number; lng: number } } | null {
  if (!data.shop || !data.drop) return null;
  const from =
    data.phase === "to_customer" && data.rider?.lat != null && data.rider.lng != null
      ? { lat: data.rider.lat, lng: data.rider.lng }
      : data.phase === "to_shop" && data.rider?.lat != null && data.rider.lng != null
        ? { lat: data.rider.lat, lng: data.rider.lng }
        : { lat: data.shop.lat, lng: data.shop.lng };
  const to =
    data.phase === "to_shop" && data.rider
      ? { lat: data.shop.lat, lng: data.shop.lng }
      : { lat: data.drop.lat, lng: data.drop.lng };
  return { from, to };
}

function useTrackingData(orderId: string, initial?: LiveTrackingMapProps["initial"]) {
  const [data, setData] = useState<TrackPayload | null>(
    initial
      ? {
          ok: true,
          status: initial.status,
          shop: { ...initial.shop, nameHi: initial.shop.nameHi ?? null },
          drop: initial.drop,
          rider: initial.rider
            ? { name: initial.rider.name, lat: initial.rider.lat, lng: initial.rider.lng, lastSeenAt: initial.rider.lastSeenAt ?? null }
            : null,
          phase:
            initial.status === "OUT_FOR_DELIVERY" || initial.status === "PICKED_UP"
              ? "to_customer"
              : initial.rider
                ? "to_shop"
                : "idle",
        }
      : null,
  );
  const [live, setLive] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders/${orderId}/tracking`, { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as TrackPayload;
      if (json.ok) {
        setData(json);
        setLive(true);
      }
    } catch {
      /* offline */
    }
  }, [orderId]);

  useEffect(() => {
    void load();
    const onEv = (e: Event) => {
      const ev = (e as CustomEvent<{ type?: string; orderId?: string }>).detail;
      if (ev?.type === "rider.location" && ev.orderId === orderId) void load();
      if (ev?.type?.startsWith("order.") && ev.orderId === orderId) void load();
    };
    window.addEventListener("gz:event", onEv);
    const poll = setInterval(() => void load(), POLL_MS);
    return () => {
      window.removeEventListener("gz:event", onEv);
      clearInterval(poll);
    };
  }, [load, orderId]);

  return { data, live };
}

function TrackingChrome({
  height,
  className,
  live,
  data,
  routeInfo,
  mode,
  setMode,
  children,
}: {
  height: number;
  className?: string;
  live: boolean;
  data: TrackPayload | null;
  routeInfo: RouteInfo | null;
  mode: "street" | "satellite";
  setMode: (m: "street" | "satellite") => void;
  children: ReactNode;
}) {
  const { lang, t } = useI18n();
  const riderKm =
    data?.rider?.lat != null && data.rider.lng != null && data.drop
      ? haversineKm(data.rider.lat, data.rider.lng, data.drop.lat, data.drop.lng)
      : null;
  const lastSeen = data?.rider?.lastSeenAt ? new Date(data.rider.lastSeenAt) : null;
  const seenAgoSec = lastSeen ? Math.max(0, Math.round((Date.now() - lastSeen.getTime()) / 1000)) : null;

  return (
    <div className={cn("overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm", className)}>
      <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-3 py-2 text-xs">
        <span className="font-bold text-gray-700">
          {lang === "hi" ? "लाइव ट्रैकिंग" : "Live tracking"}
          {data?.rider?.name ? ` · ${data.rider.name}` : ""}
        </span>
        <div className="flex items-center gap-2">
          <div className="inline-flex overflow-hidden rounded-lg border border-gray-200 bg-white text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setMode("street")}
              className={cn("min-h-11 px-3 py-1", mode === "street" ? "bg-brand-green text-white" : "text-gray-600 hover:bg-gray-50")}
            >
              {lang === "hi" ? "सड़क" : "Map"}
            </button>
            <button
              type="button"
              onClick={() => setMode("satellite")}
              className={cn("min-h-11 px-3 py-1", mode === "satellite" ? "bg-brand-green text-white" : "text-gray-600 hover:bg-gray-50")}
            >
              {lang === "hi" ? "सैटेलाइट" : "Satellite"}
            </button>
          </div>
          <span className={cn("inline-flex items-center gap-1 font-semibold", live ? "text-brand-green" : "text-gray-400")}>
            <span className={cn("h-2 w-2 rounded-full", live ? "animate-pulse bg-brand-green" : "bg-gray-300")} />
            {live ? t("orders.liveUpdates") : lang === "hi" ? "कनेक्ट हो रहा…" : "Connecting…"}
          </span>
        </div>
      </div>
      <div style={{ height }} className="gz-map relative w-full bg-[#e8eef3]">
        {children}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-gray-100 bg-gray-50 px-3 py-2 text-xs text-gray-600">
        <span className="inline-flex items-center gap-1 font-semibold text-[#E23744]">● {lang === "hi" ? "पिकअप (दुकान)" : "Pickup (shop)"}</span>
        <span className="inline-flex items-center gap-1 font-semibold text-[#0C831F]">● {lang === "hi" ? "डिलीवरी (घर)" : "Drop (home)"}</span>
        <span className="inline-flex items-center gap-1 font-semibold text-[#2563EB]">● {lang === "hi" ? "राइडर" : "Rider"}</span>
        {routeInfo && (
          <span className="font-semibold text-brand-green">
            {lang === "hi"
              ? `मार्ग ${routeInfo.distanceKm.toFixed(1)} किमी · ~${routeInfo.durationMin} मि`
              : `Route ${routeInfo.distanceKm.toFixed(1)} km · ~${routeInfo.durationMin} min`}
          </span>
        )}
        {!routeInfo && riderKm != null && data?.phase === "to_customer" && (
          <span className="font-semibold text-brand-green">
            {lang === "hi" ? `~${riderKm.toFixed(1)} किमी दूर` : `~${riderKm.toFixed(1)} km away`}
          </span>
        )}
        {seenAgoSec != null && data?.rider?.lat != null && (
          <span className="ml-auto text-gray-500">
            {seenAgoSec < 60
              ? lang === "hi"
                ? "अभी अपडेट"
                : "Updated just now"
              : lang === "hi"
                ? `${Math.floor(seenAgoSec / 60)} मि पहले`
                : `${Math.floor(seenAgoSec / 60)} min ago`}
          </span>
        )}
        {data?.rider && data.rider.lat == null && (
          <span className="font-semibold text-yellow-700">
            {lang === "hi" ? "राइडर लोकेशन प्रतीक्षित…" : "Waiting for rider GPS…"}
          </span>
        )}
      </div>
    </div>
  );
}

/** Google Maps — Zomato/Blinkit-style streets + Directions. */
function GoogleLiveMap({ orderId, height = 400, className, initial }: LiveTrackingMapProps) {
  const { lang } = useI18n();
  const apiKey = googleMapsBrowserKey();
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<GMap | null>(null);
  const markersRef = useRef<Map<string, GMarker>>(new Map());
  const directionsRef = useRef<GDirectionsRenderer | null>(null);
  const routeKeyRef = useRef("");
  const lastFitKeyRef = useRef("");
  const userZoomedRef = useRef(false);
  const { data, live } = useTrackingData(orderId, initial);
  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<"street" | "satellite">("street");
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const gmaps = await loadGoogleMaps(apiKey);
        if (cancelled || !el.current || mapRef.current) return;
        const start = data?.shop ?? initial?.shop ?? { lat: 25.3505, lng: 78.8005 };
        const map = new gmaps.Map(el.current, {
          center: { lat: start.lat, lng: start.lng },
          zoom: 15,
          mapTypeId: "roadmap",
          fullscreenControl: false,
          streetViewControl: false,
          mapTypeControl: false,
          zoomControl: true,
          zoomControlOptions: { position: gmaps.ControlPosition.RIGHT_TOP },
          clickableIcons: true,
          gestureHandling: window.matchMedia("(pointer: coarse)").matches ? "cooperative" : "greedy",
          styles: [], // default Google look
        });
        mapRef.current = map;
        directionsRef.current = new gmaps.DirectionsRenderer({
          map,
          suppressMarkers: true,
          preserveViewport: true,
          polylineOptions: { strokeColor: "#0C831F", strokeWeight: 6, strokeOpacity: 0.95 },
        });
        gmaps.event.addListener(map, "dragstart", () => {
          userZoomedRef.current = true;
          window.setTimeout(() => {
            userZoomedRef.current = false;
          }, 15_000);
        });
        setReady(true);
      } catch (e) {
        console.error("[maps] Google Maps failed", e);
        setLoadError(lang === "hi" ? "Google Maps लोड नहीं हुआ — API key जाँचें" : "Google Maps failed to load — check API key");
      }
    })();
    return () => {
      cancelled = true;
      markersRef.current.forEach((m) => m.setMap(null));
      markersRef.current.clear();
      directionsRef.current?.setMap(null);
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    map.setMapTypeId(mode === "satellite" ? "hybrid" : "roadmap");
  }, [mode, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !window.google?.maps || !data?.shop || !data.drop) return;
    const gmaps = window.google.maps;

    const shopLabel = lang === "hi" ? "पिकअप" : "Pickup";
    const dropLabel = lang === "hi" ? "डिलीवरी" : "Drop";
    const riderLabel = lang === "hi" ? "राइडर" : "Rider";

    const pins: Pin[] = [
      { key: "shop", lat: data.shop.lat, lng: data.shop.lng, label: shopLabel, color: "#E23744" },
      { key: "drop", lat: data.drop.lat, lng: data.drop.lng, label: dropLabel, color: "#0C831F" },
    ];
    if (data.rider?.lat != null && data.rider.lng != null) {
      pins.push({ key: "rider", lat: data.rider.lat, lng: data.rider.lng, label: riderLabel, color: "#2563EB" });
    }

    const keep = new Set(pins.map((p) => p.key));
    for (const [key, marker] of markersRef.current) {
      if (!keep.has(key)) {
        marker.setMap(null);
        markersRef.current.delete(key);
      }
    }
    for (const p of pins) {
      const existing = markersRef.current.get(p.key);
      if (existing) {
        existing.setPosition({ lat: p.lat, lng: p.lng });
      } else {
        const letter = p.key === "shop" ? "P" : p.key === "drop" ? "D" : "R";
        const m = new gmaps.Marker({
          map,
          position: { lat: p.lat, lng: p.lng },
          title: p.label,
          label: { text: letter, color: "#fff", fontWeight: "700", fontSize: "12px" },
          icon: {
            path: gmaps.SymbolPath.CIRCLE,
            scale: 12,
            fillColor: p.color,
            fillOpacity: 1,
            strokeColor: "#fff",
            strokeWeight: 3,
          },
          zIndex: p.key === "rider" ? 999 : 100,
        });
        markersRef.current.set(p.key, m);
      }
    }

    const fitKey = pins.map((p) => `${p.key}:${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|");
    if (fitKey !== lastFitKeyRef.current && !userZoomedRef.current) {
      lastFitKeyRef.current = fitKey;
      const bounds = new gmaps.LatLngBounds();
      for (const p of pins) bounds.extend({ lat: p.lat, lng: p.lng });
      map.fitBounds(bounds, { top: 72, bottom: 48, left: 48, right: 48 });
    }

    const ends = routeEndpoints(data);
    if (!ends || !directionsRef.current) return;
    const rk = `${ends.from.lat.toFixed(4)},${ends.from.lng.toFixed(4)}>${ends.to.lat.toFixed(4)},${ends.to.lng.toFixed(4)}`;
    if (rk === routeKeyRef.current) return;
    routeKeyRef.current = rk;

    const svc = new gmaps.DirectionsService();
    void svc.route(
      {
        origin: ends.from,
        destination: ends.to,
        travelMode: gmaps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (status === "OK" && result && directionsRef.current) {
          directionsRef.current.setDirections(result);
          const leg = result.routes[0]?.legs[0];
          if (leg) {
            setRouteInfo({
              distanceKm: (leg.distance?.value ?? 0) / 1000,
              durationMin: Math.max(1, Math.round((leg.duration?.value ?? 0) / 60)),
            });
          }
        }
      },
    );
  }, [data, lang, ready]);

  return (
    <TrackingChrome height={height} className={className} live={live} data={data} routeInfo={routeInfo} mode={mode} setMode={setMode}>
      <div ref={el} className="absolute inset-0" />
      {loadError && (
        <div className="absolute inset-x-0 bottom-2 z-10 px-3 text-center text-xs font-semibold text-red-700">{loadError}</div>
      )}
    </TrackingChrome>
  );
}

/** Leaflet fallback when Google key is missing. */
function LeafletLiveMap({ orderId, height = 400, className, initial }: LiveTrackingMapProps) {
  const { lang } = useI18n();
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LMap | null>(null);
  const markersRef = useRef<Map<string, LMarker>>(new Map());
  const routeRef = useRef<Polyline | null>(null);
  const routeCasRef = useRef<Polyline | null>(null);
  const LRef = useRef<typeof import("leaflet") | null>(null);
  const routeKeyRef = useRef("");
  const lastFitKeyRef = useRef("");
  const programmaticMoveRef = useRef(false);
  const userZoomedRef = useRef(false);
  const modeReadyRef = useRef(false);
  const { data, live } = useTrackingData(orderId, initial);
  const [mapReady, setMapReady] = useState(false);
  const [mode, setMode] = useState<"street" | "satellite">("street");
  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    let resizeObs: ResizeObserver | null = null;
    let unbindPan: (() => void) | null = null;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current || mapRef.current) return;
      LRef.current = L;
      const start = initial?.shop ?? { lat: 25.3505, lng: 78.8005 };
      const map = L.map(el.current, leafletMapOptions("track")).setView([start.lat, start.lng], 15);
      addStreetBasemap(L, map);
      L.control.zoom({ position: "topright" }).addTo(map);
      unbindPan = bindCoarseMapPan(map);
      map.on("zoomstart movestart", (e) => {
        if (programmaticMoveRef.current) return;
        if (!(e as { originalEvent?: Event }).originalEvent) return;
        userZoomedRef.current = true;
        window.setTimeout(() => {
          userZoomedRef.current = false;
        }, 15_000);
      });
      mapRef.current = map;
      const fix = () => map.invalidateSize({ animate: false });
      requestAnimationFrame(fix);
      setTimeout(fix, 120);
      setTimeout(fix, 400);
      if (typeof ResizeObserver !== "undefined" && el.current) {
        resizeObs = new ResizeObserver(fix);
        resizeObs.observe(el.current);
      }
      setMapReady(true);
    })().catch((err) => console.error("[live-map] init failed", err));
    return () => {
      cancelled = true;
      unbindPan?.();
      resizeObs?.disconnect();
      setMapReady(false);
      mapRef.current?.remove();
      mapRef.current = null;
      markersRef.current.clear();
      routeRef.current = null;
      routeCasRef.current = null;
      LRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const L = LRef.current;
    if (!mapReady || !map || !L) return;
    if (!modeReadyRef.current) {
      modeReadyRef.current = true;
      return;
    }
    map.eachLayer((layer) => {
      if (layer instanceof L.TileLayer) map.removeLayer(layer);
    });
    if (mode === "street") addStreetBasemap(L, map);
    else addSatelliteBasemap(L, map);
  }, [mode, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    const L = LRef.current;
    if (!mapReady || !map || !L || !data?.shop || !data.drop) return;

    const pins: Pin[] = [
      { key: "shop", lat: data.shop.lat, lng: data.shop.lng, label: lang === "hi" ? "पिकअप" : "Pickup", color: "#E23744" },
      { key: "drop", lat: data.drop.lat, lng: data.drop.lng, label: lang === "hi" ? "डिलीवरी" : "Drop", color: "#0C831F" },
    ];
    if (data.rider?.lat != null && data.rider.lng != null) {
      pins.push({ key: "rider", lat: data.rider.lat, lng: data.rider.lng, label: lang === "hi" ? "राइडर" : "Rider", color: "#2563EB" });
    }

    const makeIcon = (color: string, label: string) =>
      L.divIcon({ className: "gz-map-pin", html: pinHtml(color, label), iconSize: [44, 72], iconAnchor: [22, 72] });

    const keep = new Set(pins.map((p) => p.key));
    for (const [key, marker] of markersRef.current) {
      if (!keep.has(key)) {
        marker.remove();
        markersRef.current.delete(key);
      }
    }
    for (const p of pins) {
      const existing = markersRef.current.get(p.key);
      if (existing) {
        existing.setLatLng([p.lat, p.lng]);
        existing.setIcon(makeIcon(p.color, p.label));
      } else {
        markersRef.current.set(
          p.key,
          L.marker([p.lat, p.lng], { icon: makeIcon(p.color, p.label), zIndexOffset: p.key === "rider" ? 800 : 400 }).addTo(map),
        );
      }
    }

    const fitKey = pins.map((p) => `${p.key}:${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|");
    if (fitKey !== lastFitKeyRef.current && !userZoomedRef.current) {
      lastFitKeyRef.current = fitKey;
      map.invalidateSize({ animate: false });
      const bounds = L.latLngBounds(pins.map((p) => [p.lat, p.lng] as [number, number]));
      const spanKm = haversineKm(data.shop.lat, data.shop.lng, data.drop.lat, data.drop.lng);
      const maxZoom = spanKm < 1 ? 17 : spanKm < 3 ? 16 : 15;
      programmaticMoveRef.current = true;
      map.fitBounds(bounds, { paddingTopLeft: [36, 72], paddingBottomRight: [36, 36], maxZoom, animate: true });
      window.setTimeout(() => {
        programmaticMoveRef.current = false;
      }, 900);
    }

    const ends = routeEndpoints(data);
    if (!ends) return;
    const rk = `${ends.from.lat.toFixed(4)},${ends.from.lng.toFixed(4)}>${ends.to.lat.toFixed(4)},${ends.to.lng.toFixed(4)}`;
    if (rk === routeKeyRef.current && routeRef.current) return;
    routeKeyRef.current = rk;

    let cancelled = false;
    (async () => {
      const result = await fetchOsrmRoute(ends.from, ends.to);
      if (cancelled || !mapRef.current) return;
      routeRef.current?.remove();
      routeCasRef.current?.remove();
      const latlngs =
        result?.path ??
        ([
          [ends.from.lat, ends.from.lng],
          [ends.to.lat, ends.to.lng],
        ] as [number, number][]);
      setRouteInfo(result ? { distanceKm: result.distanceKm, durationMin: result.durationMin } : null);
      routeCasRef.current = L.polyline(latlngs, { color: "#fff", weight: 10, opacity: 0.95, lineJoin: "round", lineCap: "round" }).addTo(map);
      routeRef.current = L.polyline(latlngs, {
        color: "#0C831F",
        weight: 6,
        opacity: 1,
        lineJoin: "round",
        lineCap: "round",
        dashArray: result ? undefined : "10 10",
      }).addTo(map);
    })();
    return () => {
      cancelled = true;
    };
  }, [data, lang, mapReady]);

  return (
    <TrackingChrome height={height} className={className} live={live} data={data} routeInfo={routeInfo} mode={mode} setMode={setMode}>
      <div ref={el} className="absolute inset-0" />
    </TrackingChrome>
  );
}

/**
 * Live delivery map. Uses Google Maps when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is set
 * (Zomato/Blinkit-style); otherwise free Leaflet + OSM.
 */
export function LiveTrackingMap(props: LiveTrackingMapProps) {
  const key = googleMapsBrowserKey();
  if (key) return <GoogleLiveMap {...props} height={props.height ?? 400} />;
  return <LeafletLiveMap {...props} height={props.height ?? 400} />;
}
