import type { MetadataRoute } from "next";
import { SITE_URL } from "@/constants/site";

/**
 * Screens behind a sign-in carry a noindex tag instead of a rule here: a page
 * crawlers may not open can still be listed, because they never see the tag.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
