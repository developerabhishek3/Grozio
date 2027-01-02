"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useI18n } from "@/components/providers";
import { cn } from "@/components/ui";

type Item = {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

function timeAgo(iso: string, lang: string) {
  const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (sec < 60) return lang === "hi" ? "अभी" : "just now";
  if (sec < 3600) return `${Math.floor(sec / 60)}${lang === "hi" ? " मि" : "m"}`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}${lang === "hi" ? " घं" : "h"}`;
  return `${Math.floor(sec / 86400)}${lang === "hi" ? " दि" : "d"}`;
}

/** Header bell + dropdown: order activity for customer / vendor / rider / admin. */
export function NotificationBell({ initialUnread = 0 }: { initialUnread?: number }) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ top: number; left: number; width: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications?limit=25", { cache: "no-store" });
      if (!res.ok) return;
      const j = (await res.json()) as { ok?: boolean; unread?: number; items?: Item[] };
      if (j.ok) {
        setUnread(j.unread ?? 0);
        setItems(j.items ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const onEv = () => void load();
    const onOpen = () => {
      setOpen(true);
      void load();
    };
    window.addEventListener("gz:event", onEv);
    window.addEventListener("gz:open-notifications", onOpen);
    const id = setInterval(() => void load(), 45_000);
    return () => {
      window.removeEventListener("gz:event", onEv);
      window.removeEventListener("gz:open-notifications", onOpen);
      clearInterval(id);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    void load();
    const onDoc = (e: PointerEvent) => {
      const target = e.target as Node;
      if (root.current?.contains(target) || panel.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onDoc);
    const place = () => {
      const btn = root.current?.querySelector("button");
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const width = Math.min(window.innerWidth - 24, 352);
      const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - 12 - width));
      setMenu({ top: rect.bottom + 8, left, width });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("pointerdown", onDoc);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, load]);

  const markAll = async () => {
    await fetch("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ all: true }) });
    setUnread(0);
    setItems((list) => list.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
    router.refresh();
  };

  const openItem = async (n: Item) => {
    if (!n.readAt) {
      await fetch("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: n.id }) });
      setUnread((u) => Math.max(0, u - 1));
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
    }
    setOpen(false);
    if (n.link) router.push(n.link);
  };

  return (
    <div className="relative" ref={root}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white px-2.5 text-sm font-semibold hover:bg-gray-50"
        aria-label={t("common.notifications")}
        aria-expanded={open}
      >
        🔔
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 min-w-[1.1rem] rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-4 text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && menu && createPortal(
        <div ref={panel} className="fixed z-50 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl" style={{ top: menu.top, left: menu.left, width: menu.width }}>
          <div className="flex items-center justify-between border-b px-3 py-2">
            <div className="text-sm font-bold">{t("common.notifications")}</div>
            <div className="flex items-center gap-2 text-xs">
              {unread > 0 && (
                <button type="button" onClick={() => void markAll()} className="font-semibold text-brand-green">
                  {t("common.clear")}
                </button>
              )}
              <Link href="/account/notifications" onClick={() => setOpen(false)} className="font-semibold text-gray-600 hover:text-brand-green">
                {lang === "hi" ? "सभी" : "All"}
              </Link>
            </div>
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {loading && items.length === 0 && <li className="px-3 py-6 text-center text-sm text-gray-500">…</li>}
            {!loading && items.length === 0 && (
              <li className="px-3 py-8 text-center text-sm text-gray-500">{t("common.none")}</li>
            )}
            {items.map((n) => (
              <li key={n.id} className="border-b border-gray-100 last:border-0">
                <button
                  type="button"
                  onClick={() => void openItem(n)}
                  className={cn("w-full px-3 py-2.5 text-left text-sm hover:bg-gray-50", !n.readAt && "bg-green-50/60")}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className={cn("font-semibold", !n.readAt && "text-brand-green")}>{n.title}</div>
                    <div className="shrink-0 text-[10px] text-gray-400">{timeAgo(n.createdAt, lang)}</div>
                  </div>
                  <div className="mt-0.5 line-clamp-2 text-xs text-gray-600">{n.body}</div>
                  {n.link && (
                    <div className="mt-1 text-xs font-bold text-brand-green">
                      {lang === "hi" ? "ऑर्डर खोलें →" : "Open order →"}
                    </div>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>,
        document.body,
      )}
    </div>
  );
}
