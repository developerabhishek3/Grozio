"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LANG_COOKIE, makeT, pick as pickLang, type Lang, type TFn } from "@/lib/i18n";

type I18nCtx = { lang: Lang; t: TFn; pick: (en: string, hi?: string | null) => string; setLang: (l: Lang) => void };
const I18nContext = createContext<I18nCtx | null>(null);

type Toast = { id: number; title: string; body?: string; link?: string; tone?: "info" | "error" | "success" };
const ToastContext = createContext<(t: Omit<Toast, "id">) => void>(() => {});

export function Providers({ lang, loggedIn, children }: { lang: Lang; loggedIn: boolean; children: ReactNode }) {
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
    setToasts((s) => [...s.slice(-3), { ...t, id }]);
    setTimeout(() => setToasts((s) => s.filter((x) => x.id !== id)), 6000);
  }, []);

  return (
    <I18nContext.Provider value={value}>
      <ToastContext.Provider value={push}>
        {children}
        {loggedIn && <RealtimeListener onEvent={push} />}
        <div className="pointer-events-none fixed inset-x-0 top-3 z-[1000] flex flex-col items-center gap-2 px-3" aria-live="polite">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto w-full max-w-sm rounded-xl px-4 py-3 text-sm text-white shadow-lg ${t.tone === "error" ? "bg-red-600" : t.tone === "success" ? "bg-brand-green" : "bg-gray-900"}`}
            >
              <div className="font-semibold">{t.title}</div>
              {t.body && <div className="opacity-90">{t.body}</div>}
              {t.link && (
                <a className="mt-1 inline-block font-semibold underline" href={t.link}>
                  Open →
                </a>
              )}
            </div>
          ))}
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
function RealtimeListener({ onEvent }: { onEvent: (t: Omit<Toast, "id">) => void }) {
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
          onEvent({ title: ev.title, body: ev.body, link: ev.link });
          if (ev.sound) beep();
          if (document.hidden && "Notification" in window && Notification.permission === "granted") {
            new Notification(ev.title, { body: ev.body, tag: ev.orderId });
          }
        }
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
  }, [router, onEvent]);
  return null;
}
