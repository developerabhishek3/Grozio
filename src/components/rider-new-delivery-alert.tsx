"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { formatPaise } from "@/lib/money";
import { useI18n } from "./providers";

type PendingOffer = {
  id: string;
  orderId: string;
  orderNo: string;
  totalPaise: number;
  earningPaise: number;
  shopName: string;
  shopNameHi: string | null;
  locality: string | null;
};

type Feed = { ok?: boolean; count?: number; offers?: PendingOffer[] };

/** Blocking popup for delivery riders while DwaarTak is open, so a new request is accepted immediately. */
export function RiderNewDeliveryAlert() {
  const { t, pick } = useI18n();
  const router = useRouter();
  const path = usePathname();
  const [offers, setOffers] = useState<PendingOffer[]>([]);
  const [count, setCount] = useState(0);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const openBtn = useRef<HTMLButtonElement>(null);
  const processingOrderId = path.match(/^\/delivery\/assignments\/([^/]+)$/)?.[1];

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/rider/pending-offers", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as Feed;
      setOffers(json.offers ?? []);
      setCount(json.count ?? json.offers?.length ?? 0);
    } catch {
      // Keep the last known queue if the network blips.
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const onEvent = (e: Event) => {
      const ev = (e as CustomEvent<{ type?: string; orderId?: string }>).detail;
      if (ev?.type !== "assignment.offered") return;
      if (ev.orderId) {
        setHidden((prev) => {
          const next = new Set(prev);
          next.delete(ev.orderId!);
          return next;
        });
      }
      void load();
    };
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      setHidden(new Set());
      void load();
    };
    window.addEventListener("gz:event", onEvent);
    document.addEventListener("visibilitychange", onVisible);
    const id = setInterval(() => void load(), 8_000);
    return () => {
      clearTimeout(first);
      window.removeEventListener("gz:event", onEvent);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(id);
    };
  }, [load]);

  const queue = offers.filter((o) => !hidden.has(o.orderId) && o.orderId !== processingOrderId);
  const offer = queue[0] ?? null;
  const extra = Math.max(0, count - (offer ? 1 : 0));

  useEffect(() => {
    if (offer) openBtn.current?.focus();
  }, [offer]);

  if (!offer) return null;

  const shop = pick(offer.shopName, offer.shopNameHi);
  const hideQueue = () => setHidden(new Set(offers.map((o) => o.orderId)));
  const open = () => {
    setHidden((prev) => new Set(prev).add(offer.orderId));
    router.push(`/delivery/assignments/${offer.orderId}`);
  };

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rider-new-delivery-title"
      aria-describedby="rider-new-delivery-body"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") hideQueue();
      }}
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-gray-900 shadow-2xl">
        <p className="text-xs font-bold uppercase tracking-wide text-brand-green">{t("rider.newDeliveryKicker")}</p>
        <h2 id="rider-new-delivery-title" className="mt-1 text-xl font-black">
          {t("rider.newDeliveryTitle")}
        </h2>
        <p id="rider-new-delivery-body" className="mt-2 text-sm text-gray-700">
          {t("rider.newDeliveryBody", { orderNo: offer.orderNo, shop })}
        </p>
        <p className="mt-3 text-lg font-bold">
          #{offer.orderNo} · {formatPaise(offer.totalPaise)}
        </p>
        {offer.locality && <p className="text-sm text-gray-600">{offer.locality}</p>}
        {offer.earningPaise > 0 && <p className="text-sm text-gray-600">{formatPaise(offer.earningPaise)}</p>}
        {extra > 0 && <p className="mt-2 text-sm font-semibold text-brand-green">{t("rider.moreWaiting", { count: extra })}</p>}
        <div className="mt-5 grid gap-2">
          <button
            ref={openBtn}
            type="button"
            onClick={open}
            className="min-h-11 rounded-lg bg-brand-green px-4 text-sm font-bold text-white hover:bg-brand-green-dark"
          >
            {t("staff.openOrder")}
          </button>
          <button type="button" onClick={hideQueue} className="min-h-11 rounded-lg border px-4 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            {t("staff.later")}
          </button>
        </div>
      </div>
    </div>
  );
}
