import { getServiceClient, isServerConfigured } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils/string";
import { ownerText } from "@/lib/restaurant/placeholders";

export type PublicMenuMeta = {
  name: string;
  tagline?: string;
  address?: string;
  logoUrl?: string;
  coverUrl?: string;
};

/**
 * Minimal restaurant details for link previews (WhatsApp, Instagram, Google).
 * Never throws: a missing preview must not break the menu page.
 */
export async function getPublicMenuMeta(
  slug: string,
): Promise<PublicMenuMeta | null> {
  if (!isServerConfigured()) return null;
  try {
    const { data } = await getServiceClient()
      .from("restaurants")
      .select("name, tagline, address, logo_url, cover_url, status, menu_public_enabled")
      .eq("slug", slugify(slug) || slug)
      .limit(1)
      .maybeSingle();
    if (!data || data.status !== "published" || data.menu_public_enabled === false) {
      return null;
    }
    const str = (v: unknown) =>
      typeof v === "string" && v.trim() ? v.trim() : undefined;
    const name = str(data.name);
    if (!name) return null;
    return {
      name,
      tagline: ownerText(data.tagline),
      address: ownerText(data.address),
      logoUrl: str(data.logo_url),
      coverUrl: str(data.cover_url),
    };
  } catch {
    return null;
  }
}
