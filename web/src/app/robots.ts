import type { MetadataRoute } from "next";
import { SITE_URL } from "@/constants/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/m/"],
      disallow: [
        "/api/",
        "/admin",
        "/dashboard",
        "/orders",
        "/billing",
        "/restaurant",
        "/categories",
        "/menu-items",
        "/themes",
        "/qr",
        "/translations",
        "/settings",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
