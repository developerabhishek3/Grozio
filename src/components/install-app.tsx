"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/components/providers";

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

export function InstallAppBanner() {
  const { t } = useI18n();
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if (window.matchMedia("(display-mode: standalone)").matches) return;
    if (sessionStorage.getItem("dt-install-dismissed") === "1") return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as BeforeInstallPromptEvent);
      setHidden(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (hidden || !evt) return null;
  return (
    <div className="fixed inset-x-3 bottom-20 z-[80] mx-auto max-w-md rounded-2xl border border-brand-green/20 bg-white p-3 shadow-xl md:bottom-4">
      <div className="text-sm font-bold">{t("common.installApp")}</div>
      <p className="mt-0.5 text-xs text-gray-600">{t("common.installHint")}</p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          className="rounded-lg bg-brand-green px-3 py-1.5 text-sm font-bold text-white"
          onClick={async () => {
            await evt.prompt();
            setHidden(true);
            setEvt(null);
          }}
        >
          {t("common.install")}
        </button>
        <button
          type="button"
          className="rounded-lg px-3 py-1.5 text-sm font-semibold text-gray-600"
          onClick={() => {
            sessionStorage.setItem("dt-install-dismissed", "1");
            setHidden(true);
          }}
        >
          {t("common.close")}
        </button>
      </div>
    </div>
  );
}
