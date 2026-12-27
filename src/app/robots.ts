import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/vendor/register", "/delivery/register"],
      // Private pages send noindex headers so search engines can remove them.
      disallow: ["/api/", "/invoice/"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
