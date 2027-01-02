"use client";

/* eslint-disable @next/next/no-img-element -- local app icon */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/components/providers";
import {
  dismissInstallPrompt,
  getInstallPrompt,
  getServerInstallPrompt,
  installApp,
  openInBrowser,
  subscribeInstallPrompt,
} from "@/lib/install-prompt";
import { detectDevice } from "@/lib/device";

function DownloadIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`${className} shrink-0`}>
      <path d="M12 3v12m-5-5 5 5 5-5M5 16v4h14v-4" />
    </svg>
  );
}

export function DownloadAppButton({ className = "" }: { className?: string }) {
  const { lang } = useI18n();
  const { ready, installed, busy } = useSyncExternalStore(subscribeInstallPrompt, getInstallPrompt, getServerInstallPrompt);
  if (!ready || installed) return null;
  return (
    <button
      type="button"
      data-download-app
      disabled={busy}
      onClick={() => void installApp()}
      className={`h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-brand-green px-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-green-dark disabled:opacity-60 sm:px-3 ${className || "inline-flex"}`}
    >
      <DownloadIcon className="h-4 w-4" />
      {lang === "hi" ? "ऐप डाउनलोड करें" : "Download app"}
    </button>
  );
}

export function DownloadAppBanner() {
  const { lang } = useI18n();
  const { ready, installed } = useSyncExternalStore(subscribeInstallPrompt, getInstallPrompt, getServerInstallPrompt);
  if (!ready || installed) return null;
  return (
    <section aria-label={lang === "hi" ? "द्वार तक ऐप" : "DwaarTak app"} className="no-print mb-4 flex items-center justify-between gap-2 rounded-xl border border-brand-yellow/60 bg-brand-yellow/15 p-2.5 lg:hidden">
      <div className="flex min-w-0 items-center gap-2">
        <img src="/icons/icon-192.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-lg" />
        <div className="min-w-0">
          <p className="text-sm font-bold leading-tight">{lang === "hi" ? "द्वार तक ऐप" : "DwaarTak app"}</p>
          <p className="text-xs leading-4 text-gray-600">{lang === "hi" ? "होम स्क्रीन पर जोड़ें" : "Add to your home screen"}</p>
        </div>
      </div>
      <DownloadAppButton />
    </section>
  );
}

function getInstructions(hi: boolean): { title: string; inApp: boolean; browser?: string; steps: string[] } {
  const ua = navigator.userAgent;
  const { ios, android, inApp } = detectDevice(ua, navigator.maxTouchPoints);
  const macSafari = /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/.test(ua);

  if (inApp) {
    return {
      title: hi ? "अगर न खुले, तो ऐसे खोलें" : "If it doesn’t open, do this",
      inApp: true,
      browser: ios ? "Safari" : android ? "Chrome" : undefined,
      steps: ios
        ? hi
          ? ["इस ऐप के मेनू (•••) को खोलें और “Safari में खोलें” या “ब्राउज़र में खोलें” चुनें।", "Safari में शेयर बटन दबाएँ, फिर “होम स्क्रीन में जोड़ें” चुनें।", "“जोड़ें” दबाएँ।"]
          : ["Open this app’s menu (•••) and choose “Open in Safari” or “Open in browser”.", "In Safari, tap Share, then choose “Add to Home Screen”.", "Tap “Add”."]
        : hi
          ? ["इस ऐप के मेनू (⋮) को खोलें और “Chrome में खोलें” या “ब्राउज़र में खोलें” चुनें।", "Chrome के मेनू में “ऐप इंस्टॉल करें” या “होम स्क्रीन में जोड़ें” चुनें।"]
          : ["Open this app’s menu (⋮) and choose “Open in Chrome” or “Open in browser”.", "In Chrome’s menu, choose “Install app” or “Add to Home screen”."],
    };
  }
  if (ios && /CriOS\//.test(ua)) {
    return {
      title: hi ? "iPhone या iPad पर Chrome से इंस्टॉल करें" : "Install from Chrome on iPhone or iPad",
      inApp: false,
      steps: hi
        ? ["Chrome के एड्रेस बार में शेयर बटन दबाएँ।", "नीचे स्क्रॉल करें और “होम स्क्रीन में जोड़ें” चुनें।", "“जोड़ें” दबाएँ।", "अगर यह विकल्प न दिखे, तो dwaartak.in को Safari में खोलकर यही करें।"]
        : ["Tap the Share button in Chrome’s address bar.", "Scroll down and choose “Add to Home Screen”.", "Tap “Add”.", "If you don’t see that option, open dwaartak.in in Safari and do the same."],
    };
  }
  if (ios) {
    return {
      title: hi ? "iPhone या iPad पर इंस्टॉल करें" : "Install on iPhone or iPad",
      inApp: false,
      steps: hi
        ? [
            "Safari में शेयर बटन दबाएँ। अगर शेयर बटन न दिखे, तो ••• मेनू खोलें।",
            "नीचे स्क्रॉल करें और “होम स्क्रीन में जोड़ें” चुनें।",
            "अगर “वेब ऐप के रूप में खोलें” विकल्प दिखे, तो उसे चालू रखें और “जोड़ें” दबाएँ।",
          ]
        : [
            "Tap the Share button in Safari. If you don’t see it, open the ••• menu and tap Share.",
            "Scroll down and choose “Add to Home Screen”.",
            "If “Open as Web App” appears, keep it on, then tap “Add”.",
          ],
    };
  }
  if (android) {
    const samsung = /SamsungBrowser/i.test(ua);
    return {
      title: hi ? "Android पर इंस्टॉल करें" : "Install on Android",
      inApp: false,
      steps: samsung
        ? hi
          ? ["Samsung Internet के नीचे वाले मेनू (☰) को खोलें।", "“पेज इसमें जोड़ें” चुनें, फिर “होम स्क्रीन” चुनें।"]
          : ["Open the Samsung Internet menu (☰) at the bottom of the screen.", "Choose “Add page to”, then “Home screen”."]
        : hi
          ? ["Chrome के ऊपर दाईं ओर तीन बिंदु (⋮) वाले मेनू को खोलें।", "“ऐप इंस्टॉल करें” या “होम स्क्रीन में जोड़ें” चुनें।", "“इंस्टॉल करें” दबाकर पुष्टि करें।"]
          : ["Tap the three-dot menu (⋮) in the top-right corner of Chrome.", "Choose “Install app” or “Add to Home screen”.", "Tap “Install” to confirm."],
    };
  }
  if (macSafari) {
    return {
      title: hi ? "Mac पर इंस्टॉल करें" : "Install on Mac",
      inApp: false,
      steps: hi
        ? ["Safari के File मेनू को खोलें।", "“Add to Dock” चुनें और “Add” दबाएँ।"]
        : ["Open the File menu in Safari.", "Choose “Add to Dock”, then click “Add”."],
    };
  }
  return {
    title: hi ? "ऐप इंस्टॉल करें" : "Install the app",
    inApp: false,
    steps: hi
      ? ["ब्राउज़र के मेनू या एड्रेस बार में इंस्टॉल विकल्प खोलें।", "“ऐप इंस्टॉल करें” या “होम स्क्रीन में जोड़ें” चुनें।"]
      : ["Open your browser menu or use the install icon in the address bar.", "Choose “Install app” or “Add to Home Screen”."],
  };
}

export function InstallAppBanner() {
  const { t, lang } = useI18n();
  const { open, event, instructions, busy } = useSyncExternalStore(subscribeInstallPrompt, getInstallPrompt, getServerInstallPrompt);
  const dialog = useRef<HTMLDivElement>(null);
  const instructionRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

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
        const items = [...dialog.current.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]")];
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
      previousFocus?.focus?.({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (open && instructions) instructionRef.current?.scrollIntoView({ block: "nearest" });
  }, [open, instructions]);

  if (!open) return null;

  const hi = lang === "hi";
  const instruction = getInstructions(hi);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return createPortal(
    <div className="install-overlay fixed inset-0 z-[1000] flex items-end justify-center bg-black/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-[2px] sm:items-center">
      <div
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-app-title"
        aria-describedby="install-app-description"
        className="install-dialog relative max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto overscroll-contain rounded-3xl bg-white text-center text-brand-ink shadow-2xl outline-none"
      >
        <div className={`relative bg-gradient-to-b from-brand-yellow/30 to-white px-6 pb-2 ${instructions ? "pt-5" : "pt-9"}`}>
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
          <img src="/icons/icon-192.png" alt="" width={72} height={72} className={`mx-auto rounded-[18px] shadow-md ${instructions ? "h-14 w-14" : "h-[72px] w-[72px]"}`} />
        </div>
        <div className="px-6 pb-6 pt-3">
          <h2 id="install-app-title" className="text-2xl font-extrabold leading-tight tracking-tight">{t("common.installApp")}</h2>
          <p id="install-app-description" className="mx-auto mt-2 text-balance text-sm leading-6 text-gray-600">{t("common.installHint")}</p>
          {instructions && instruction.browser && (
            <button
              type="button"
              onClick={openInBrowser}
              className="mt-4 flex min-h-12 w-full items-center justify-center rounded-xl bg-brand-green px-4 py-2 text-base font-bold text-white transition-colors hover:bg-brand-green-dark"
            >
              {hi ? `${instruction.browser} में खोलकर इंस्टॉल करें` : `Open in ${instruction.browser} to install`}
            </button>
          )}
          {instructions && (
            <div ref={instructionRef} role="status" className="mt-4 rounded-xl border border-brand-yellow/50 bg-brand-yellow/15 p-3 text-left text-sm leading-5 text-brand-ink">
              <p className="mb-2 font-bold">{instruction.title}</p>
              <ol className="list-decimal space-y-2 pl-5">
                {instruction.steps.map((step) => <li key={step}>{step}</li>)}
              </ol>
              {instruction.inApp && (
                <div className="mt-3">
                  <p className="break-all text-xs">{window.location.href}</p>
                  <button type="button" onClick={copyLink} className="mt-2 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 font-semibold">
                    {copied ? (hi ? "लिंक कॉपी हो गया" : "Link copied") : hi ? "लिंक कॉपी करें" : "Copy link"}
                  </button>
                </div>
              )}
            </div>
          )}
          <div className="mt-5 space-y-2.5">
            {(!instructions || (event && !instruction.inApp)) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void installApp()}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-green px-4 py-2 text-base font-bold text-white transition-colors hover:bg-brand-green-dark disabled:opacity-60"
              >
                <DownloadIcon />
                {t("common.install")}
              </button>
            )}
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
