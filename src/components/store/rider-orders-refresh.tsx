"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

const POLL_MS = 5000;

/** Reloads the rider Orders tab when a new offer or active delivery appears. */
export function RiderOrdersRefresh({ signature }: { signature: string }) {
  const router = useRouter();
  const current = useRef(signature);

  useEffect(() => {
    current.current = signature;
  }, [signature]);

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      try {
        const res = await fetch("/api/mobile/rider", { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as { offers?: { id: string; status: string; order?: { status?: string } }[]; active?: { id: string; status: string; order?: { status?: string } }[] };
        const next = [...(json.offers ?? []), ...(json.active ?? [])].map((a) => `${a.id}:${a.status}:${a.order?.status ?? ""}`).sort().join(",");
        if (cancelled || next === current.current) return;
        current.current = next;
        router.refresh();
      } catch {
        /* offline */
      }
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };

    const timer = setInterval(() => void check(), POLL_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("gz:event", check);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("gz:event", check);
    };
  }, [router]);

  return null;
}
