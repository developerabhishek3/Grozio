"use client";

import { useEffect } from "react";

export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    const local = location.hostname === "localhost" || location.hostname === "127.0.0.1";
    if (process.env.NODE_ENV !== "production" && !local) return;

    const register = () => {
      try {
        void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
      } catch {
        // The website remains usable when service workers are restricted.
      }
    };
    if (document.readyState === "complete") {
      register();
      return;
    }
    window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);
  return null;
}
