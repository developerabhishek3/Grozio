"use client";

import { useSyncExternalStore } from "react";

export type RiderGps = { lat: number; lng: number; at: string };

let latest: RiderGps | null = null;
const listeners = new Set<() => void>();

/** Shares this phone's position with the map on the same page, which is quicker than asking the server. */
export function publishRiderGps(lat: number, lng: number) {
  latest = { lat, lng, at: new Date().toISOString() };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Latest position of this phone. Always null for customers and admins. */
export function useRiderGps() {
  return useSyncExternalStore(subscribe, () => latest, () => null);
}
