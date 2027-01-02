"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { isStaffPushEvent } from "@/lib/push-events";
import { pushActive } from "@/lib/push-client";
import { LANG_COOKIE, makeT, pick as pickLang, type Lang, type TFn } from "@/lib/i18n";
import { RiderNewDeliveryAlert } from "./rider-new-delivery-alert";
import { StaffNewOrderAlert } from "./staff-new-order-alert";

type I18nCtx = { lang: Lang; t: TFn; pick: (en: string, hi?: string | null) => string; setLang: (l: Lang) => void };
const I18nContext = createContext<I18nCtx | null>(null);

type Toast = {
  id: number;
  title: string;
  body?: string;
  link?: string;
  tone?: "info" | "error" | "success";
  /** Order / assignment alerts stay longer and open order or notification list on tap. */
  kind?: "order" | "info";
};
const ToastContext = createContext<(t: Omit<Toast, "id">) => void>(() => {});

export function Providers({ lang, loggedIn, staff = false, rider = false, children }: { lang: Lang; loggedIn: boolean; staff?: boolean; rider?: boolean; children: ReactNode }) {
  const router = useRouter();
  const value = useMemo<I18nCtx>(
    () => ({
      lang,
      t: makeT(lang),
      pick: (en, hi) => pickLang(lang, en, hi),
      setLang: (l) => {
        document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
        document.documentElement.lang = l;
        router.refresh();
      },
    }),
    [lang, router],
  );

  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((s) => [...s.slice(-2), { ...t, id }]);
    const ms = t.kind === "order" ? 18_000 : 6_000;
    setTimeout(() => setToasts((s) => s.filter((x) => x.id !== id)), ms);
  }, []);

  const dismiss = useCallback((id: number) => setToasts((s) => s.filter((x) => x.id !== id)), []);

  const openToast = useCallback(
    (t: Toast) => {
      dismiss(t.id);
      if (t.link) {
        router.push(t.link);
        return;
      }
      window.dispatchEvent(new CustomEvent("gz:open-notifications"));
      router.push("/account/notifications");
    },
    [dismiss, router],
  );

  return (
    <I18nContext.Provider value={value}>
      <ToastContext.Provider value={push}>
        {children}
        {loggedIn && <RealtimeListener onEvent={push} staff={staff} rider={rider} />}
        {staff && <StaffNewOrderAlert />}
        {rider && <RiderNewDeliveryAlert />}
        <div className="pointer-events-none fixed inset-x-0 top-3 z-[1000] flex flex-col items-center gap-2 px-3" aria-live="polite">
          {toasts.map((t) => {
            const order = t.kind === "order";
            return (
              <div
                key={t.id}
                role="button"
                tabIndex={0}
                onClick={() => openToast(t)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openToast(t);
                  }
                }}
                className={`pointer-events-auto w-full max-w-md cursor-pointer rounded-2xl px-4 py-3.5 text-sm text-white shadow-2xl ring-2 ring-white/30 transition hover:brightness-110 ${
                  t.tone === "error"
                    ? "bg-red-600"
                    : order || t.tone === "success"
                      ? "bg-brand-green"
                      : "bg-gray-900"
                } ${order ? "animate-gz-pop" : ""}`}
              >
                <div className="flex items-start gap-3">
                  <span className="text-2xl leading-none" aria-hidden>
                    {order ? "🔔" : "ℹ️"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-white/80">
                      {order ? (lang === "hi" ? "नया ऑर्डर अपडेट" : "New order update") : lang === "hi" ? "अलर्ट" : "Alert"}
                    </div>
                    <div className="mt-0.5 font-bold leading-snug">{t.title}</div>
                    {t.body && <div className="mt-0.5 text-sm opacity-95">{t.body}</div>}
                    <div className="mt-2 text-xs font-bold underline">
                      {t.link
                        ? lang === "hi"
                          ? "ऑर्डर खोलें →"
                          : "Open order →"
                        : lang === "hi"
                          ? "सूचनाएँ खोलें →"
                          : "Open notifications →"}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Dismiss"
                    className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold hover:bg-white/30"
                    onClick={(e) => {
                      e.stopPropagation();
                      dismiss(t.id);
                    }}
                  >
                    ✕
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </ToastContext.Provider>
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const c = useContext(I18nContext);
  if (!c) throw new Error("useI18n outside provider");
  return c;
}

export function useToast() {
  return useContext(ToastContext);
}

function beep() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.2);
    });
  } catch {
    /* audio blocked until user interaction */
  }
}

type ServerEvent = { type: string; orderId?: string; title?: string; body?: string; link?: string; sound?: boolean };

/** Subscribes to /api/stream (SSE). Refreshes server-rendered data and alerts on important events. */
function RealtimeListener({ onEvent, staff, rider }: { onEvent: (t: Omit<Toast, "id">) => void; staff: boolean; rider: boolean }) {
  const router = useRouter();
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let es: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    const connect = () => {
      es = new EventSource("/api/stream");
      es.onmessage = (m) => {
        let ev: ServerEvent;
        try {
          ev = JSON.parse(m.data);
        } catch {
          return;
        }
        window.dispatchEvent(new CustomEvent("gz:event", { detail: ev }));
        if (ev.title && ev.type !== "rider.location") {
          const isOrder = ev.type.startsWith("order.") || ev.type.startsWith("assignment.") || !!ev.orderId;
          // Staff and riders get a lasting popup for new work; keep the toast for other updates.
          const staffNewOrder = staff && ev.type === "order.new";
          const riderOffer = rider && ev.type === "assignment.offered";
          if (!staffNewOrder && !riderOffer) {
            onEvent({
              title: ev.title,
              body: ev.body,
              link: ev.link,
              kind: isOrder ? "order" : "info",
              tone: isOrder ? "success" : "info",
            });
          }
          if (ev.sound || isOrder) beep();
          const pushed = pushActive() && (isStaffPushEvent(ev.type.replace("order.", "")) || riderOffer);
          const riderOfferEcho = riderOffer && !ev.body;
          if (!pushed && !riderOfferEcho && document.hidden && "Notification" in window && Notification.permission === "granted") {
            try {
              const n = new Notification(ev.title, { body: ev.body, tag: ev.orderId ?? ev.type });
              n.onclick = () => {
                window.focus();
                if (ev.link) router.push(ev.link);
                else {
                  window.dispatchEvent(new CustomEvent("gz:open-notifications"));
                  router.push("/account/notifications");
                }
                n.close();
              };
            } catch {
              // Mobile browsers require notifications to be shown by a service worker.
              if ("serviceWorker" in navigator) {
                void navigator.serviceWorker
                  .getRegistration()
                  .then((reg) => reg?.showNotification(ev.title!, { body: ev.body, tag: ev.orderId ?? ev.type, data: { link: ev.link } }))
                  .catch(() => {});
              }
            }
          }
        }
        // The map fetches rider positions itself; reloading the page every few seconds would waste data.
        if (ev.type === "rider.location") return;
        if (refreshTimer.current) clearTimeout(refreshTimer.current);
        refreshTimer.current = setTimeout(() => router.refresh(), 300);
      };
      es.onerror = () => {
        es?.close();
        retry = setTimeout(connect, 5000);
      };
    };
    connect();
    return () => {
      es?.close();
      if (retry) clearTimeout(retry);
    };
  }, [router, onEvent, staff, rider]);
  return null;
}
