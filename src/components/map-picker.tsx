"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "leaflet/dist/leaflet.css";
import type { Map as LMap, Marker as LMarker } from "leaflet";
import { useI18n } from "@/components/providers";
import { addStreetBasemap } from "@/lib/map-basemap";
import { googleMapsBrowserKey, loadGoogleMaps, type GMap, type GMarker } from "@/lib/google-maps";

const NIWARI = { lat: 25.3505, lng: 78.8005 };

function pinHtml(color = "#E23744") {
  return `<div style="transform:translate(-50%,-100%);filter:drop-shadow(0 2px 4px rgba(0,0,0,.35))">
    <svg width="36" height="48" viewBox="0 0 36 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M18 0C8.06 0 0 8.06 0 18c0 13.5 18 30 18 30s18-16.5 18-30C36 8.06 27.94 0 18 0z" fill="${color}"/>
      <circle cx="18" cy="18" r="7.5" fill="#fff"/>
    </svg>
  </div>`;
}

type MapPickerProps = {
  name?: string;
  initial?: { lat: number; lng: number } | null;
  onChange?: (p: { lat: number; lng: number }) => void;
  height?: number;
  readOnly?: boolean;
  markers?: { lat: number; lng: number; label: string; color?: string }[];
};

function PickerChrome({
  height,
  elRef,
  readOnly,
  picked,
  locating,
  locError,
  locate,
  name,
  initial,
  children,
}: {
  height: number;
  elRef: RefObject<HTMLDivElement | null>;
  readOnly?: boolean;
  picked: boolean;
  locating: boolean;
  locError: string | null;
  locate: () => void;
  name: string;
  initial?: { lat: number; lng: number } | null;
  children?: ReactNode;
}) {
  const { lang } = useI18n();
  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div className="relative">
        <div ref={elRef} style={{ height }} className="gz-map w-full bg-[#e8eef3]" />
        {children}
        {!readOnly && (
          <>
            <div className="pointer-events-none absolute left-3 top-3 z-[500] max-w-[70%]">
              <div className={`rounded-full px-3 py-1.5 text-xs font-semibold shadow-md ${picked ? "bg-brand-green text-white" : "bg-white text-gray-700"}`}>
                {picked
                  ? lang === "hi"
                    ? "✓ लोकेशन चुनी गई"
                    : "✓ Location selected"
                  : lang === "hi"
                    ? "पिन खींचें या मैप पर टैप करें"
                    : "Drag the pin or tap the map"}
              </div>
            </div>
            <button
              type="button"
              onClick={locate}
              disabled={locating}
              className="absolute bottom-3 right-3 z-[500] flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2.5 text-xs font-bold text-brand-green shadow-lg ring-1 ring-black/5 disabled:opacity-60"
            >
              <span aria-hidden className="text-base leading-none">
                ◎
              </span>
              {locating ? (lang === "hi" ? "खोज रहे…" : "Locating…") : lang === "hi" ? "मेरी लोकेशन" : "Use my location"}
            </button>
            <input type="hidden" name={`${name}Lat`} defaultValue={initial?.lat ?? NIWARI.lat} required data-gz-lat />
            <input type="hidden" name={`${name}Lng`} defaultValue={initial?.lng ?? NIWARI.lng} required data-gz-lng />
          </>
        )}
      </div>
      {!readOnly && (
        <div className="flex items-start gap-2 border-t border-gray-100 bg-gray-50 px-3 py-2 text-xs text-gray-600">
          <span className="mt-0.5 text-brand-green" aria-hidden>
            ●
          </span>
          <span>
            {lang === "hi"
              ? "पिन को अपने घर के ठीक ऊपर लाएँ — डिलीवरी पार्टनर यहीं आएगा।"
              : "Move the pin to your exact door — the delivery partner will come here."}
            {locError && <span className="mt-1 block font-semibold text-red-600">{locError}</span>}
          </span>
        </div>
      )}
    </div>
  );
}

function writeHidden(root: HTMLElement | null, lat: number, lng: number) {
  if (!root) return;
  const latEl = root.querySelector<HTMLInputElement>("[data-gz-lat]");
  const lngEl = root.querySelector<HTMLInputElement>("[data-gz-lng]");
  const p = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
  if (latEl) latEl.value = String(p.lat);
  if (lngEl) lngEl.value = String(p.lng);
  return p;
}

function GoogleMapPicker({ name = "", initial, onChange, height = 320, readOnly, markers }: MapPickerProps) {
  const { lang } = useI18n();
  const wrap = useRef<HTMLDivElement>(null);
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<GMap | null>(null);
  const markerRef = useRef<GMarker | null>(null);
  const onChangeRef = useRef(onChange);
  const [picked, setPicked] = useState(Boolean(initial));
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let cancelled = false;
    const key = googleMapsBrowserKey();
    (async () => {
      const gmaps = await loadGoogleMaps(key);
      if (cancelled || !el.current || mapRef.current) return;
      const start = initial ?? NIWARI;
      const map = new gmaps.Map(el.current, {
        center: start,
        zoom: initial ? 17 : 15,
        mapTypeId: "roadmap",
        fullscreenControl: false,
        streetViewControl: false,
        mapTypeControl: false,
        zoomControl: true,
        gestureHandling: "greedy",
      });
      mapRef.current = map;

      for (const m of markers ?? []) {
        new gmaps.Marker({
          map,
          position: { lat: m.lat, lng: m.lng },
          title: m.label,
          icon: {
            path: gmaps.SymbolPath.CIRCLE,
            scale: 9,
            fillColor: m.color ?? "#E23744",
            fillOpacity: 1,
            strokeColor: "#fff",
            strokeWeight: 2,
          },
        });
      }
      if (markers && markers.length > 1) {
        const b = new gmaps.LatLngBounds();
        for (const m of markers) b.extend({ lat: m.lat, lng: m.lng });
        map.fitBounds(b, 48);
      }
      if (readOnly) return;

      const set = (lat: number, lng: number) => {
        const p = writeHidden(wrap.current, lat, lng);
        if (!p) return;
        setPicked(true);
        setLocError(null);
        onChangeRef.current?.(p);
      };

      const marker = new gmaps.Marker({
        map,
        position: start,
        draggable: true,
        icon: {
          path: gmaps.SymbolPath.CIRCLE,
          scale: 11,
          fillColor: "#0C831F",
          fillOpacity: 1,
          strokeColor: "#fff",
          strokeWeight: 3,
        },
      });
      markerRef.current = marker;
      set(start.lat, start.lng);

      gmaps.event.addListener(marker, "dragend", () => {
        const pos = marker.getPosition();
        if (!pos) return;
        set(pos.lat(), pos.lng());
      });
      gmaps.event.addListener(map, "click", (...args: unknown[]) => {
        const e = args[0] as { latLng?: { lat: () => number; lng: () => number } };
        if (!e.latLng) return;
        const lat = e.latLng.lat();
        const lng = e.latLng.lng();
        marker.setPosition({ lat, lng });
        set(lat, lng);
        map.panTo({ lat, lng });
      });
    })().catch((e) => console.error("[map-picker] Google init failed", e));

    return () => {
      cancelled = true;
      markerRef.current?.setMap(null);
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const locate = () => {
    if (!navigator.geolocation) {
      setLocError(lang === "hi" ? "इस डिवाइस पर GPS उपलब्ध नहीं है" : "GPS is not available on this device");
      return;
    }
    setLocating(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const ll = { lat: p.coords.latitude, lng: p.coords.longitude };
        mapRef.current?.setCenter(ll);
        mapRef.current?.setZoom(18);
        markerRef.current?.setPosition(ll);
        writeHidden(wrap.current, ll.lat, ll.lng);
        setPicked(true);
        setLocating(false);
        onChangeRef.current?.(ll);
      },
      (err) => {
        setLocating(false);
        setLocError(
          err.code === 1
            ? lang === "hi"
              ? "लोकेशन की अनुमति दें"
              : "Allow location access to use GPS"
            : lang === "hi"
              ? "लोकेशन नहीं मिल सकी — पिन खींचें"
              : "Couldn’t get GPS — drag the pin instead",
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  return (
    <div ref={wrap}>
      <PickerChrome height={height} elRef={el} readOnly={readOnly} picked={picked} locating={locating} locError={locError} locate={locate} name={name} initial={initial} />
    </div>
  );
}

function LeafletMapPicker({ name = "", initial, onChange, height = 320, readOnly, markers }: MapPickerProps) {
  const { lang } = useI18n();
  const wrap = useRef<HTMLDivElement>(null);
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LMap | null>(null);
  const markerRef = useRef<LMarker | null>(null);
  const onChangeRef = useRef(onChange);
  const [picked, setPicked] = useState(Boolean(initial));
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let cancelled = false;
    let resizeObs: ResizeObserver | null = null;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current || mapRef.current) return;
      const start = initial ?? NIWARI;
      const map = L.map(el.current, {
        zoomControl: false,
        attributionControl: true,
        scrollWheelZoom: true,
      }).setView([start.lat, start.lng], initial ? 17 : 15);

      addStreetBasemap(L, map);
      L.control.zoom({ position: "topright" }).addTo(map);
      mapRef.current = map;

      const fixSize = () => map.invalidateSize({ animate: false });
      requestAnimationFrame(fixSize);
      setTimeout(fixSize, 120);
      setTimeout(fixSize, 400);
      if (typeof ResizeObserver !== "undefined" && el.current) {
        resizeObs = new ResizeObserver(fixSize);
        resizeObs.observe(el.current);
      }

      const makePin = (color: string) =>
        L.divIcon({ className: "gz-map-pin", html: pinHtml(color), iconSize: [36, 48], iconAnchor: [18, 48] });

      for (const m of markers ?? []) {
        L.marker([m.lat, m.lng], { icon: makePin(m.color ?? "#E23744") })
          .addTo(map)
          .bindTooltip(m.label, { permanent: true, direction: "top", offset: [0, -44], className: "gz-map-tip" });
      }
      if (markers?.length && markers.length > 1) {
        map.fitBounds(L.latLngBounds(markers.map((m) => [m.lat, m.lng] as [number, number])), { padding: [48, 48] });
      }
      if (readOnly) return;

      const set = (lat: number, lng: number) => {
        const p = writeHidden(wrap.current, lat, lng);
        if (!p) return;
        setPicked(true);
        setLocError(null);
        onChangeRef.current?.(p);
      };

      const marker = L.marker([start.lat, start.lng], { draggable: true, icon: makePin("#0C831F"), autoPan: true }).addTo(map);
      markerRef.current = marker;
      set(start.lat, start.lng);

      marker.on("dragend", () => {
        const ll = marker.getLatLng();
        set(ll.lat, ll.lng);
      });
      map.on("click", (e) => {
        marker.setLatLng(e.latlng);
        set(e.latlng.lat, e.latlng.lng);
        map.panTo(e.latlng, { animate: true });
      });
    })();

    return () => {
      cancelled = true;
      resizeObs?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const locate = () => {
    if (!navigator.geolocation) {
      setLocError(lang === "hi" ? "इस डिवाइस पर GPS उपलब्ध नहीं है" : "GPS is not available on this device");
      return;
    }
    setLocating(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const ll = { lat: p.coords.latitude, lng: p.coords.longitude };
        mapRef.current?.setView([ll.lat, ll.lng], 18, { animate: true });
        markerRef.current?.setLatLng([ll.lat, ll.lng]);
        writeHidden(wrap.current, ll.lat, ll.lng);
        setPicked(true);
        setLocating(false);
        onChangeRef.current?.(ll);
      },
      (err) => {
        setLocating(false);
        setLocError(
          err.code === 1
            ? lang === "hi"
              ? "लोकेशन की अनुमति दें"
              : "Allow location access to use GPS"
            : lang === "hi"
              ? "लोकेशन नहीं मिल सकी — पिन खींचें"
              : "Couldn’t get GPS — drag the pin instead",
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  return (
    <div ref={wrap}>
      <PickerChrome height={height} elRef={el} readOnly={readOnly} picked={picked} locating={locating} locError={locError} locate={locate} name={name} initial={initial} />
    </div>
  );
}

/**
 * Map pin picker. Uses Google Maps when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is set;
 * otherwise free Leaflet/OSM. Writes `${name}Lat` / `${name}Lng` for server actions.
 */
export function MapPicker(props: MapPickerProps) {
  if (googleMapsBrowserKey()) return <GoogleMapPicker {...props} />;
  return <LeafletMapPicker {...props} />;
}
