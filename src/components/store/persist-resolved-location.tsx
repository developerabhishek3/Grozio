"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { readLocationCookie, setLocationCookie, type SavedLocation } from "@/lib/location";

/** Keep the location cookie in sync after the account page looks up a street address. */
export function PersistResolvedLocation({ location }: { location: SavedLocation }) {
  const router = useRouter();
  useEffect(() => {
    if (!location.formatted && !location.nearby && !location.road) return;
    const saved = readLocationCookie();
    if (saved && saved.formatted === location.formatted && saved.nearby === location.nearby && saved.road === location.road && saved.lat === location.lat && saved.lng === location.lng) return;
    setLocationCookie(location);
    router.refresh();
  }, [location, router]);
  return null;
}
