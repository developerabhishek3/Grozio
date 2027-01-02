"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const POLL_MS = 4000;

/** Keeps the customer order page current even when the live event stream drops. */
export function OrderLiveRefresh({ orderId, status }: { orderId: string; status: string }) {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    let current = status;

    const refreshIfChanged = async () => {
      try {
        const res = await fetch(`/api/orders/${orderId}/tracking`, { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as { ok?: boolean; status?: string };
        if (cancelled || !json.ok || !json.status || json.status === current) return;
        current = json.status;
        router.refresh();
      } catch {
        /* offline */
      }
    };

    const onEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ type?: string; orderId?: string }>).detail;
      if (detail?.orderId === orderId && (detail.type?.startsWith("order.") || detail.type?.startsWith("assignment."))) {
        void refreshIfChanged();
      }
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshIfChanged();
    };

    void refreshIfChanged();
    const timer = setInterval(() => void refreshIfChanged(), POLL_MS);
    window.addEventListener("gz:event", onEvent);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("gz:event", onEvent);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [orderId, router, status]);

  return null;
}
