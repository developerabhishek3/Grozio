"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/components/providers";

/** Locks page scroll and covers the portal chrome while the rider is navigating. */
export function RiderDeliveryMode({ children }: { children: ReactNode }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return <div className="fixed inset-0 z-50 flex h-dvh flex-col bg-white pt-[env(safe-area-inset-top)]">{children}</div>;
}

/** Compact bottom panel for pickup / start-delivery actions while the live map fills the screen. */
export function RiderNavPanel({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-t-2xl border-t border-gray-200 bg-white/95 shadow-[0_-8px_24px_rgba(0,0,0,0.12)] backdrop-blur-sm pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="max-h-[42dvh] space-y-2 overflow-y-auto px-3 pt-3">{children}</div>
    </div>
  );
}

/** Lets the rider open or leave a full-screen live map. Active deliveries start expanded. */
export function RiderMapStage({
  preferFullScreen,
  header,
  fullMap,
  panel,
  compact,
}: {
  preferFullScreen: boolean;
  header: ReactNode;
  fullMap: ReactNode;
  panel: ReactNode;
  compact: ReactNode;
}) {
  const { t } = useI18n();
  const [full, setFull] = useState(preferFullScreen);

  if (full) {
    return (
      <RiderDeliveryMode>
        <div className="flex shrink-0 items-center gap-2 border-b border-gray-200 px-2 py-2 sm:px-3">
          {header}
          <button
            type="button"
            onClick={() => setFull(false)}
            aria-label={t("rider.exitFullScreen")}
            className="inline-flex min-h-11 shrink-0 items-center rounded-lg border px-3 text-sm font-semibold text-gray-700"
          >
            {t("rider.exitFullScreen")}
          </button>
        </div>
        <div className="relative min-h-0 flex-1">
          {fullMap}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10">
            <div className="pointer-events-auto">{panel}</div>
          </div>
        </div>
      </RiderDeliveryMode>
    );
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => setFull(true)}
        className="flex min-h-11 w-full items-center justify-center rounded-lg bg-brand-green px-4 text-sm font-bold text-white"
      >
        ⛶ {t("rider.fullScreen")}
      </button>
      {compact}
    </div>
  );
}

/** Compact delivery actions stay on screen; OTP / cash / proof open in a sheet. */
export function RiderDeliverySheet({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const sheet = sheetRef.current;
    const focusable = sheet?.querySelector<HTMLElement>("input, button, select, textarea, [href]");
    focusable?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        return;
      }
      if (e.key !== "Tab" || !sheet) return;
      const nodes = [...sheet.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
        (n) => !n.hasAttribute("disabled"),
      );
      if (nodes.length === 0) return;
      const first = nodes[0]!;
      const last = nodes[nodes.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (wasOpen.current && !open) triggerRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  return (
    <div className="rounded-t-2xl border-t border-gray-200 bg-white/95 shadow-[0_-8px_24px_rgba(0,0,0,0.12)] backdrop-blur-sm pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="space-y-2 px-3 pt-3">
        {summary}
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-12 w-full items-center justify-center rounded-lg bg-brand-green text-base font-semibold text-white"
        >
          ✅ {t("rider.complete")}
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-[60] flex flex-col justify-end bg-black/40" onClick={() => setOpen(false)}>
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id={titleId} className="text-base font-bold">
                {t("rider.complete")}
              </h2>
              <button type="button" onClick={() => setOpen(false)} className="min-h-11 px-2 font-semibold text-gray-600">
                {t("common.close")}
              </button>
            </div>
            {children}
          </div>
        </div>
      )}
    </div>
  );
}
