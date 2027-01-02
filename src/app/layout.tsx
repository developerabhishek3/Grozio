import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppSplash } from "@/components/app-splash";
import { InstallAppBanner } from "@/components/install-app";
import { Providers } from "@/components/providers";
import { ServiceWorker } from "@/components/service-worker";
import { getLang } from "@/lib/i18n/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getSettings } from "@/server/settings";
import { absoluteUrl, SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from "@/lib/seo";
import { AUTO_OPEN_CHROME_SCRIPT } from "@/lib/device";
import { APPLE_STARTUP_IMAGES } from "@/lib/splash-screens";
import { JsonLd } from "@/components/json-ld";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    title: { default: SITE_TITLE, template: `%s · ${s.brand.name}` },
    description: SITE_DESCRIPTION,
    applicationName: s.brand.name,
    metadataBase: new URL(SITE_URL),
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    ...(process.env.GOOGLE_SITE_VERIFICATION
      ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } }
      : {}),
    openGraph: {
      type: "website",
      siteName: "DwaarTak",
      locale: "en_IN",
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      images: [{ url: absoluteUrl("/og-dwaartak.png"), width: 1200, height: 630, alt: "DwaarTak" }],
    },
    appleWebApp: { capable: true, title: s.brand.name, statusBarStyle: "default", startupImage: APPLE_STARTUP_IMAGES },
    other: { "apple-mobile-web-app-capable": "yes" },
    icons: { icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }, { url: "/icons/icon.svg" }], apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }] },
    manifest: "/manifest.webmanifest",
  };
}

export const viewport: Viewport = {
  themeColor: "#F8CB46",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [lang, user, settings] = await Promise.all([getLang(), getCurrentUser(), getSettings()]);
  return (
    <html lang={lang} className="h-full">
      <body className="min-h-full antialiased">
        <script dangerouslySetInnerHTML={{ __html: AUTO_OPEN_CHROME_SCRIPT }} />
        <AppSplash />
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "WebSite",
                "@id": `${SITE_URL}/#website`,
                name: "DwaarTak",
                alternateName: ["Dwaar Tak", "Dwaartak.in", "द्वार तक"],
                url: `${SITE_URL}/`,
                inLanguage: ["en-IN", "hi-IN"],
                publisher: { "@id": `${SITE_URL}/#organization` },
              },
              {
                "@type": "Organization",
                "@id": `${SITE_URL}/#organization`,
                name: "DwaarTak",
                alternateName: ["Dwaar Tak", "द्वार तक"],
                url: `${SITE_URL}/`,
                logo: absoluteUrl("/icons/icon-512.png"),
                description: SITE_DESCRIPTION,
                email: settings.brand.supportEmail,
                telephone: settings.brand.supportPhone ? `+${settings.brand.supportPhone}` : undefined,
                contactPoint: {
                  "@type": "ContactPoint",
                  contactType: "customer support",
                  email: settings.brand.supportEmail,
                  telephone: settings.brand.supportPhone ? `+${settings.brand.supportPhone}` : undefined,
                  areaServed: "IN",
                  availableLanguage: ["en", "hi"],
                },
                areaServed: { "@type": "City", name: "Niwari" },
              },
            ],
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__dtInstallPrompt=e;});window.addEventListener('appinstalled',function(){window.__dtInstallPrompt=null;});`,
          }}
        />
        <Providers lang={lang} loggedIn={Boolean(user)} staff={user?.role === "ADMIN" || user?.role === "SUBADMIN"} rider={user?.role === "DELIVERY"}>
          <InstallAppBanner />
          {children}
        </Providers>
        <ServiceWorker />
      </body>
    </html>
  );
}
