"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { detectDevice } from "@/lib/device";
import { installApp } from "@/lib/install-prompt";
import { clearOrderNotification, pushSupported, subscribeToPush } from "@/lib/push-client";
import { useI18n } from "./providers";

type State = "checking" | "connecting" | "on" | "ask" | "blocked" | "install" | "unsupported" | "failed";

function currentState(): State {
  if (pushSupported()) {
    if (Notification.permission === "granted") return "on";
    return Notification.permission === "denied" ? "blocked" : "ask";
  }
  // iPhone and iPad allow web push only after the app is added to the Home Screen.
  const { ios } = detectDevice(navigator.userAgent, navigator.maxTouchPoints);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && !standalone ? "install" : "unsupported";
}

const AUTO_ASK_KEY = "dt-alerts-auto-asked";
let askedThisVisit = false;

/** Browsers block sites whose request is dismissed repeatedly, so ask automatically at most twice per device. */
function mayAutoAsk() {
  if (askedThisVisit) return false;
  try {
    return Number(localStorage.getItem(AUTO_ASK_KEY) ?? 0) < 2;
  } catch {
    return true;
  }
}

function markAutoAsked() {
  askedThisVisit = true;
  try {
    localStorage.setItem(AUTO_ASK_KEY, String(Number(localStorage.getItem(AUTO_ASK_KEY) ?? 0) + 1));
  } catch {
    // Without storage this still asks only once per visit.
  }
}

/** Keeps this device registered for order alerts, and asks by itself when permission is missing. */
export function OrderAlerts() {
  const { lang } = useI18n();
  const hi = lang === "hi";
  const path = usePathname();
  const rider = path.startsWith("/delivery");
  const [state, setState] = useState<State>("checking");
  const [busy, setBusy] = useState(false);

  const sync = useCallback(async () => {
    const next = currentState();
    if (next !== "on") return setState(next);
    // Registration can be slow on a new browser; say so if it takes long, and clear it when done.
    const slow = setTimeout(() => setState("connecting"), 10_000);
    try {
      await subscribeToPush();
      clearTimeout(slow);
      setState("on");
    } catch {
      clearTimeout(slow);
      setState("failed");
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => void sync(), 0);
    // Permission can be changed in browser settings while this page stays open.
    const onVisible = () => {
      if (document.visibilityState === "visible") void sync();
    };
    document.addEventListener("visibilitychange", onVisible);
    const repeat = setInterval(() => void sync(), 30 * 60_000);
    return () => {
      clearTimeout(id);
      clearInterval(repeat);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [sync]);

  useEffect(() => {
    const orderId = path.match(/^\/(?:sub)?admin\/orders\/([^/]+)$/)?.[1] ?? path.match(/^\/delivery\/assignments\/([^/]+)$/)?.[1];
    if (orderId) void clearOrderNotification(orderId).catch(() => {});
  }, [path]);

  const enable = useCallback(async () => {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        await subscribeToPush(true);
        setState("on");
      } else {
        setState(permission === "denied" ? "blocked" : "ask");
      }
    } catch {
      setState("failed");
    } finally {
      setBusy(false);
    }
  }, []);

  // Alerts are on by default: show the browser's Allow request without waiting for the button.
  useEffect(() => {
    if (state !== "ask" || !mayAutoAsk()) return;
    const ask = () => {
      if (!mayAutoAsk()) return;
      markAutoAsked();
      void enable();
    };
    // Chrome can ask as soon as the page opens. Safari and Firefox allow it only after a tap.
    if (/Chrome\//.test(navigator.userAgent)) {
      const id = setTimeout(ask, 600);
      return () => clearTimeout(id);
    }
    const onTap = (e: MouseEvent) => {
      if (!(e.target as Element).closest?.("[data-order-alerts]")) ask();
    };
    document.addEventListener("click", onTap, { capture: true, once: true });
    return () => document.removeEventListener("click", onTap, { capture: true });
  }, [state, enable]);

  if (state === "checking" || state === "on") return null;

  const text = {
    connecting: hi ? "अलर्ट चालू हो रहे हैं। इसमें एक मिनट तक लग सकता है।" : "Turning on alerts. This can take up to a minute.",
    ask: rider
      ? hi
        ? "ऐप बंद होने पर भी नई डिलीवरी की सूचना पाएँ।"
        : "Get new delivery requests on this device even when the app is closed."
      : hi
        ? "ऐप बंद होने पर भी नए ऑर्डर की सूचना पाएँ।"
        : "Get new orders on this device even when the app is closed.",
    failed: hi ? "अलर्ट चालू नहीं हो सके। इंटरनेट जाँचें और फिर कोशिश करें।" : "Alerts could not be turned on. Check your internet and try again.",
    install: hi ? "iPhone पर अलर्ट के लिए पहले द्वार तक को होम स्क्रीन पर जोड़ें, फिर वहीं से खोलें।" : "On iPhone, first add DwaarTak to your Home Screen, then open it from there to turn on alerts.",
    blocked: hi ? "इस डिवाइस पर सूचनाएँ बंद हैं। ब्राउज़र या ऐप की सेटिंग में द्वार तक के लिए सूचनाओं को अनुमति दें।" : "Notifications are blocked on this device. Allow them for DwaarTak in your browser or app settings.",
    unsupported: hi ? "यह ब्राउज़र ऑर्डर अलर्ट नहीं दिखा सकता। द्वार तक को Chrome में खोलें।" : "This browser can’t show order alerts. Open DwaarTak in Chrome.",
  }[state];
  const button =
    state === "install"
      ? { label: hi ? "तरीका देखें" : "Show me how", onClick: () => void installApp() }
      : state === "ask" || state === "failed"
        ? { label: state === "ask" ? (hi ? "अलर्ट चालू करें" : "Turn on alerts") : hi ? "फिर कोशिश करें" : "Try again", onClick: () => void enable() }
        : null;

  return (
    <section data-order-alerts aria-label={hi ? "ऑर्डर अलर्ट" : "Order alerts"} className="no-print mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-brand-yellow bg-brand-yellow/15 p-3">
      <span className="text-2xl leading-none" aria-hidden>🔔</span>
      <div className="min-w-0 flex-1 basis-52">
        <p className="text-sm font-bold">{state === "connecting" ? (hi ? "ऑर्डर अलर्ट" : "Order alerts") : hi ? "ऑर्डर अलर्ट बंद हैं" : "Order alerts are off"}</p>
        <p className="text-sm text-gray-700">{text}</p>
      </div>
      {button && (
        <button
          type="button"
          disabled={busy}
          onClick={button.onClick}
          className="min-h-11 w-full rounded-lg bg-brand-green px-4 text-sm font-bold text-white hover:bg-brand-green-dark disabled:opacity-60 sm:w-auto"
        >
          {busy ? (hi ? "चालू हो रहा है…" : "Turning on…") : button.label}
        </button>
      )}
    </section>
  );
}
