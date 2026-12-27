import type { Metadata } from "next";

export const SITE_URL = "https://dwaartak.in";
export const SITE_TITLE = "DwaarTak — Food, Sweets & Grocery Delivery in Niwari";
export const SITE_DESCRIPTION =
  "Order food, sweets, cakes, groceries and daily essentials online with DwaarTak. Home delivery from local restaurants and DwaarTak's own store in Niwari, Madhya Pradesh.";

export function absoluteUrl(path = "/") {
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function pageMetadata({
  title,
  description,
  path,
  image,
  absoluteTitle = false,
}: {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  absoluteTitle?: boolean;
}): Metadata {
  const url = absoluteUrl(path);
  const fullTitle = absoluteTitle ? title : `${title} · DwaarTak`;
  const images = image
    ? [{ url: absoluteUrl(image), alt: title }]
    : [{ url: absoluteUrl("/og-dwaartak.png"), width: 1200, height: 630, alt: "DwaarTak — delivery in Niwari" }];
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      siteName: "DwaarTak",
      locale: "en_IN",
      url,
      title: fullTitle,
      description,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: images.map((i) => i.url),
    },
  };
}
