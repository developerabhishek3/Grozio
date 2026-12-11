"use client";

import { useEffect, useState } from "react";
import { useI18n } from "./providers";

/** Seconds left until a vendor's acceptance deadline. */
export function AcceptCountdown({ deadline }: { deadline: string }) {
  const { t } = useI18n();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  if (now === null) return null;
  const s = Math.round((new Date(deadline).getTime() - now) / 1000);
  return s > 0 ? (
    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${s < 60 ? "bg-red-100 text-red-700" : "bg-yellow-100 text-yellow-800"}`}>⏱ {t("vendor.acceptWithin", { s })}</span>
  ) : (
    <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">{t("vendor.acceptOverdue")}</span>
  );
}
