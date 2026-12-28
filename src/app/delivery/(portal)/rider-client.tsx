"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useI18n, useToast } from "@/components/providers";
import { cn } from "@/components/ui";
import { publishRiderGps } from "@/lib/rider-gps";
import { toggleOnline } from "@/app/actions/delivery";

function currentPosition(): Promise<GeolocationPosition | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { enableHighAccuracy: true, timeout: 8000 });
  });
}

export function OnlineToggle({ online, disabled }: { online: boolean; disabled?: boolean }) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      disabled={disabled || pending}
      onClick={() =>
        start(async () => {
          const fd = new FormData();
          fd.set("online", online ? "0" : "1");
          if (!online) {
            const pos = await currentPosition();
            if (pos) {
              fd.set("lat", String(pos.coords.latitude));
              fd.set("lng", String(pos.coords.longitude));
            }
          }
          const res = await toggleOnline(null, fd);
          if (!res?.ok) toast({ title: res?.error ?? "Error", tone: "error" });
          router.refresh();
        })
      }
      className={cn(
        "flex w-full items-center justify-center gap-3 rounded-2xl py-5 text-xl font-black shadow disabled:opacity-50",
        online ? "bg-brand-green text-white" : "bg-gray-200 text-gray-700",
      )}
    >
      <span className={cn("h-4 w-4 rounded-full", online ? "animate-pulse bg-white" : "bg-gray-500")} />
      {pending ? "…" : online ? `${t("rider.online")} — ${t("rider.goOffline")}` : t("rider.goOnline")}
    </button>
  );
}

/** Keeps the screen on, because phones stop sharing GPS from a web page once the screen locks. */
function useScreenAwake(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (stopped) void next.release();
        else lock = next;
      } catch {
        // Refused, for example in battery saver. Tracking still works while the screen is on.
      }
    };
    void request();
    // The browser drops the lock when the rider switches apps, so ask again when they return.
    document.addEventListener("visibilitychange", request);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [on]);
}

/** While online or delivering, streams the rider's GPS position (throttled) so customers can track deliveries live. */
export function LocationHeartbeat({ active, delivering }: { active: boolean; delivering: boolean }) {
  useScreenAwake(delivering);
  const { t } = useI18n();
  const last = useRef(0);
  const [status, setStatus] = useState<"idle" | "ok" | "denied">("idle");
  useEffect(() => {
    if (!active || !("geolocation" in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setStatus("ok");
        // Move the rider's own map right away instead of waiting for the server.
        publishRiderGps(pos.coords.latitude, pos.coords.longitude);
        if (Date.now() - last.current < 4_000) return;
        last.current = Date.now();
        void fetch("/api/rider/location", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
        }).catch(() => {});
      },
      (err) => setStatus(err.code === err.PERMISSION_DENIED ? "denied" : "idle"),
      { enableHighAccuracy: true, maximumAge: 2_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [active]);
  if (!active) return null;
  return (
    <p className={cn("text-center text-xs", status === "denied" ? "font-semibold text-red-600" : "text-gray-500")}>
      {status === "denied" ? "⚠️ Location permission denied — enable GPS / लोकेशन अनुमति दें" : `📡 ${t("rider.shareLocation")}`}
    </p>
  );
}
