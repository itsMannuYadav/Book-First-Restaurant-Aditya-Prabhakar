import { COLLECTIONS } from "@/lib/firebase/collections";
import { getAdminDb, isAdminConfigured } from "@/lib/firebase/admin";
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
  if (!isAdminConfigured()) return null;
  try {
    const snap = await getAdminDb()
      .collection(COLLECTIONS.restaurants)
      .where("slug", "==", slugify(slug) || slug)
      .limit(1)
      .get();
    const data = snap.docs[0]?.data();
    if (!data || data.status === "archived" || data.menuPublicEnabled === false) {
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
      logoUrl: str(data.logoUrl),
      coverUrl: str(data.coverUrl),
    };
  } catch {
    return null;
  }
}
