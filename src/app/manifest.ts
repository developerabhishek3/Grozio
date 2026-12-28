import type { MetadataRoute } from "next";
import { SPLASH_BACKGROUND } from "@/lib/splash-screens";
import { getSettings } from "@/server/settings";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const s = await getSettings();
  return {
    id: "/",
    name: `${s.brand.name} — ${s.brand.tagline}`,
    short_name: s.brand.name,
    description: s.brand.tagline,
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: SPLASH_BACKGROUND,
    theme_color: "#F8CB46",
    lang: "en-IN",
    categories: ["food", "shopping"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
    shortcuts: [
      { name: "Orders", short_name: "Orders", url: "/orders", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Cart", short_name: "Cart", url: "/cart", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Delivery", short_name: "Delivery", url: "/delivery", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
