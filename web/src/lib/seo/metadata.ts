import type { Metadata } from "next";
import { BRAND } from "@/constants/brand";
import { seoPage } from "@/lib/seo/pages";

/** Title, description, canonical link and share previews for a public page. */
export function pageMetadata(path: string, options: { languages?: Record<string, string>; locale?: string; article?: boolean } = {}): Metadata {
  const { title, description, updated } = seoPage(path);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path, ...(options.languages ? { languages: options.languages } : {}) },
    openGraph: {
      siteName: BRAND.name,
      title,
      description,
      url: path,
      locale: options.locale ?? "en_IN",
      ...(options.article ? { type: "article" as const, modifiedTime: updated } : { type: "website" as const }),
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** For screens behind a sign-in: search engines may open them but not list them. */
export const PRIVATE_PAGE: Metadata = { robots: { index: false, follow: false } };
