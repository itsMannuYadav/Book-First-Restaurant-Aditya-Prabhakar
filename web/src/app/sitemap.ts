import type { MetadataRoute } from "next";
import { ROUTES } from "@/constants/routes";
import { SITE_URL } from "@/constants/site";
import { QR_GUIDE_LANGUAGES } from "@/lib/seo/languages";
import { SEO_PAGES } from "@/lib/seo/pages";

export default function sitemap(): MetadataRoute.Sitemap {
  const languages = Object.fromEntries(Object.entries(QR_GUIDE_LANGUAGES).map(([lang, path]) => [lang, `${SITE_URL}${path}`]));
  return SEO_PAGES.map(({ path, updated }) => ({
    url: `${SITE_URL}${path}`,
    lastModified: updated,
    ...(path === ROUTES.guideQrMenu || path === ROUTES.guideQrMenuHindi ? { alternates: { languages } } : {}),
  }));
}
