import type { Metadata, Viewport } from "next";
import "./globals.css";
import { InstallAppBanner } from "@/components/install-app";
import { Providers } from "@/components/providers";
import { ServiceWorker } from "@/components/service-worker";
import { getLang } from "@/lib/i18n/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getSettings } from "@/server/settings";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    title: { default: `${s.brand.name} — ${s.brand.tagline}`, template: `%s · ${s.brand.name}` },
    description: s.brand.tagline,
    applicationName: s.brand.name,
    metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
    appleWebApp: { capable: true, title: s.brand.name, statusBarStyle: "default" },
    icons: { icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }, { url: "/icons/icon.svg" }], apple: "/icons/apple-touch-icon.png" },
    manifest: "/manifest.webmanifest",
  };
}

export const viewport: Viewport = {
  themeColor: "#F8CB46",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [lang, user] = await Promise.all([getLang(), getCurrentUser()]);
  return (
    <html lang={lang} className="h-full">
      <body className="min-h-full antialiased">
        <script
          dangerouslySetInnerHTML={{
            __html: `window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__dtInstallPrompt=e;});window.addEventListener('appinstalled',function(){window.__dtInstallPrompt=null;});`,
          }}
        />
        <Providers lang={lang} loggedIn={Boolean(user)}>
          <InstallAppBanner />
          {children}
        </Providers>
        <ServiceWorker />
      </body>
    </html>
  );
}
