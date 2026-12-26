"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { isChopatiLive } from "@/lib/chopati";

/** Refresh server-rendered ordering controls when Chopati opens or closes. */
export function ChopatiRefresh({ initialLive }: { initialLive: boolean }) {
  const router = useRouter();
  useEffect(() => {
    let last = initialLive;
    const check = () => {
      const live = isChopatiLive();
      if (live !== last) {
        last = live;
        router.refresh();
      }
    };
    const timer = window.setInterval(check, 15000);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [initialLive, router]);
  return null;
}
