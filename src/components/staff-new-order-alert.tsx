"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { formatPaise } from "@/lib/money";
import { useI18n } from "./providers";

type PendingOrder = {
  id: string;
  orderNo: string;
  totalPaise: number;
  shopName: string;
  shopNameHi: string | null;
  customerName: string | null;
};

type Feed = { ok?: boolean; count?: number; orders?: PendingOrder[] };

/** Blocking popup for admins and subadmins while DwaarTak is open, so a new order is processed immediately. */
export function StaffNewOrderAlert() {
  const { t, pick } = useI18n();
  const router = useRouter();
  const path = usePathname();
  const [orders, setOrders] = useState<PendingOrder[]>([]);
  const [count, setCount] = useState(0);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const openBtn = useRef<HTMLButtonElement>(null);
  const processingOrder = /^\/(?:sub)?admin\/orders\/[^/]+$/.test(path);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/staff/pending-orders", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as Feed;
      setOrders(json.orders ?? []);
      setCount(json.count ?? json.orders?.length ?? 0);
    } catch {
      // Keep the last known queue if the network blips.
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const onEvent = (e: Event) => {
      const ev = (e as CustomEvent<{ type?: string; orderId?: string }>).detail;
      if (ev?.type !== "order.new" && ev?.type !== "order.unaccepted_alert") return;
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

  const queue = orders.filter((o) => !hidden.has(o.id));
  const order = processingOrder ? null : (queue[0] ?? null);
  const extra = Math.max(0, count - (order ? 1 : 0));

  useEffect(() => {
    if (order) openBtn.current?.focus();
  }, [order]);

  if (!order) return null;

  const shop = pick(order.shopName, order.shopNameHi);
  const hideQueue = () => setHidden(new Set(orders.map((o) => o.id)));
  const open = () => {
    setHidden((prev) => new Set(prev).add(order.id));
    router.push(`/subadmin/orders/${order.id}`);
  };

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="staff-new-order-title"
      aria-describedby="staff-new-order-body"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") hideQueue();
      }}
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-gray-900 shadow-2xl">
        <p className="text-xs font-bold uppercase tracking-wide text-brand-green">{t("staff.newOrderKicker")}</p>
        <h2 id="staff-new-order-title" className="mt-1 text-xl font-black">
          {t("staff.newOrderTitle")}
        </h2>
        <p id="staff-new-order-body" className="mt-2 text-sm text-gray-700">
          {t("staff.newOrderBody", { orderNo: order.orderNo, shop })}
        </p>
        <p className="mt-3 text-lg font-bold">
          #{order.orderNo} · {formatPaise(order.totalPaise)}
        </p>
        {order.customerName && <p className="text-sm text-gray-600">{order.customerName}</p>}
        {extra > 0 && <p className="mt-2 text-sm font-semibold text-brand-green">{t("staff.moreWaiting", { count: extra })}</p>}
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
