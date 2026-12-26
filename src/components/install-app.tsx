"use client";

/* eslint-disable @next/next/no-img-element -- local app icon */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/components/providers";
import {
  clearInstallEvent,
  dismissInstallPrompt,
  getInstallPrompt,
  getServerInstallPrompt,
  subscribeInstallPrompt,
} from "@/lib/install-prompt";

export function InstallAppBanner() {
  const { t, lang } = useI18n();
  const { open, event } = useSyncExternalStore(subscribeInstallPrompt, getInstallPrompt, getServerInstallPrompt);
  const [instructions, setInstructions] = useState(false);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        dismissInstallPrompt();
      } else if (e.key === "Tab" && dialog.current) {
        const items = [...dialog.current.querySelectorAll<HTMLElement>("button:not(:disabled)")];
        if (!items.length) return;
        const first = items[0]!;
        const last = items[items.length - 1]!;
        if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  async function install() {
    if (!event) {
      setInstructions(true);
      return;
    }
    setBusy(true);
    try {
      await event.prompt();
      await event.userChoice;
      clearInstallEvent();
      dismissInstallPrompt();
    } catch {
      clearInstallEvent();
      setInstructions(true);
    } finally {
      setBusy(false);
    }
  }

  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const hi = lang === "hi";
  const instruction = ios
    ? hi
      ? "Safari में शेयर बटन दबाएँ, फिर “होम स्क्रीन में जोड़ें” चुनें।"
      : "In Safari, tap the Share button, then choose “Add to Home Screen”."
    : hi
      ? "ब्राउज़र के मेनू या एड्रेस बार में “ऐप इंस्टॉल करें” या “होम स्क्रीन में जोड़ें” चुनें।"
      : "Open your browser menu or address bar and choose “Install app” or “Add to Home Screen”.";

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-[2px] sm:items-center">
      <div
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-app-title"
        aria-describedby="install-app-description"
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-3xl bg-white text-center text-brand-ink shadow-2xl outline-none"
      >
        <div className="relative bg-gradient-to-b from-brand-yellow/30 to-white px-6 pb-2 pt-9">
          <button
            type="button"
            onClick={dismissInstallPrompt}
            aria-label={t("common.close")}
            className="group absolute right-2.5 top-2.5 inline-flex h-11 w-11 items-center justify-center rounded-full"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white text-brand-ink shadow-sm transition-colors group-hover:bg-gray-100 group-active:bg-gray-200">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-[18px] w-[18px]">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </span>
          </button>
          <img src="/icons/icon-192.png" alt="" width={72} height={72} className="mx-auto h-[72px] w-[72px] rounded-[18px] shadow-md" />
        </div>
        <div className="px-6 pb-6 pt-3">
          <h2 id="install-app-title" className="text-2xl font-extrabold leading-tight tracking-tight">{t("common.installApp")}</h2>
          <p id="install-app-description" className="mx-auto mt-2 text-balance text-sm leading-6 text-gray-600">{t("common.installHint")}</p>
          {instructions && (
            <p role="status" className="mt-4 rounded-xl border border-brand-yellow/50 bg-brand-yellow/15 p-3 text-left text-sm leading-5 text-brand-ink">
              {instruction}
            </p>
          )}
          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={install}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-green px-4 py-2 text-base font-bold text-white transition-colors hover:bg-brand-green-dark disabled:opacity-60"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0">
                <path d="M12 3v12m-5-5 5 5 5-5M5 16v4h14v-4" />
              </svg>
              {t("common.install")}
            </button>
            <button
              type="button"
              onClick={dismissInstallPrompt}
              className="min-h-12 w-full rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-brand-ink transition-colors hover:bg-gray-50 active:bg-gray-100"
            >
              {t("common.close")}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
