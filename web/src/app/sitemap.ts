import type { MetadataRoute } from "next";
import { DEMO_MENU_SLUG, ROUTES } from "@/constants/routes";
import { SITE_URL } from "@/constants/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}${ROUTES.home}`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}${ROUTES.signup}`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}${ROUTES.publicMenu(DEMO_MENU_SLUG)}`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}${ROUTES.ownerDemo}`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}${ROUTES.login}`, changeFrequency: "yearly", priority: 0.3 },
    ...[ROUTES.about, ROUTES.contact, ROUTES.pricing, ROUTES.terms, ROUTES.privacy, ROUTES.refunds, ROUTES.shipping].map((path) => ({
      url: `${SITE_URL}${path}`,
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
  ];
}
