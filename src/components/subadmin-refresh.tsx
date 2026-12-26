"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Fallback refresh in case a realtime event is missed. */
export function SubadminRefresh() {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const active = document.activeElement;
      if (active && ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName)) return;
      router.refresh();
    }, 20_000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}
