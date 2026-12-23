import type { SupabaseClient } from "@supabase/supabase-js";
import { shownPhoto } from "@/lib/menu/dish-photos";
import type { PlatformSettings } from "@/lib/platform/settings";
import { mapCategoryRow, mapMenuItemRow, mapRestaurantRow } from "@/lib/supabase/mappers";
import { throwIfError } from "@/lib/supabase/rows";
import { slugify } from "@/lib/utils/string";
import type { Category, DietTag, MenuItemRecord, PublicMenuData } from "@/types";

/**
 * The guest menu, in one request. Runs on the server for the first paint and
 * in the browser as a fallback, always with the visitor's own (guest) rights.
 */
export async function readPublicMenu(
  db: SupabaseClient,
  slug: string,
  settings: Promise<PlatformSettings>,
): Promise<PublicMenuData | null> {
  // Loaded alongside, so the menu never flashes a photo or look we took down.
  const [{ data, error }, platform] = await Promise.all([
    db
      .from("restaurants")
      // By key: a table that points at both restaurants and dishes would make
      // the plain names ambiguous, and every guest menu would stop opening.
      .select("*, categories!categories_restaurant_id_fkey(*), menu_items!menu_items_restaurant_id_fkey(*)")
      .eq("slug", slugify(slug) || slug)
      .limit(1)
      .maybeSingle(),
    settings,
  ]);
  throwIfError(error);
  if (!data) return null;
  const { categories: categoryRows, menu_items: itemRows, ...row } = data;
  const restaurant = mapRestaurantRow(row);
  if (restaurant.status === "archived") return null;
  // Owners without the `menu` module have no public page. This mirrors the
  // owner's `modules.menu` onto the (publicly readable) restaurant doc; it is
  // kept in sync by the admin cascade and on every owner sign-in.
  if (restaurant.menuPublicEnabled === false) return null;

  const byPlace = (a: { sortOrder: number }, b: { sortOrder: number }) => a.sortOrder - b.sortOrder;
  const categories: Category[] = (categoryRows ?? []).map(mapCategoryRow).sort(byPlace);
  const items: MenuItemRecord[] = (itemRows ?? [])
    .map(mapMenuItemRow)
    .sort((a: MenuItemRecord, b: MenuItemRecord) => byPlace(a, b) || a.name.localeCompare(b.name));
  const visibleCategories = categories.filter((c) => c.isVisible);

  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      slug: restaurant.slug,
      tagline: restaurant.tagline || undefined,
      logoUrl: restaurant.logoUrl || undefined,
      coverUrl: restaurant.coverUrl || undefined,
      address: restaurant.address || undefined,
      timing: restaurant.timing || undefined,
      phone: restaurant.phone || undefined,
      whatsapp: restaurant.whatsapp || undefined,
      googleReviewUrl: restaurant.googleReviewUrl || undefined,
      upiId: restaurant.upiId || undefined,
      currency: restaurant.currency,
      theme: restaurant.theme,
      menuView: restaurant.menuView,
      autoThemes: restaurant.autoThemes,
      mutedOccasions: restaurant.mutedOccasions,
      status: restaurant.status,
      orderingEnabled: restaurant.orderingEnabled,
      requireGuestGps: restaurant.requireGuestGps !== false,
      location: restaurant.location,
      orderGeoRadiusMeters: restaurant.orderGeoRadiusMeters,
      tables: restaurant.tables
        .filter((t) => t.isActive)
        .map(({ id, label, area, extra }) => ({ id, label, ...(area ? { area } : {}), ...(extra ? { extra } : {}) })),
      baseLanguage: restaurant.baseLanguage,
      languages: restaurant.menuLanguages,
      i18n: restaurant.i18n,
    },
    categories: visibleCategories.map((category) => ({
      id: category.id,
      name: category.name,
      icon: category.icon || undefined,
      description: category.description || undefined,
      sortOrder: category.sortOrder,
      i18n: category.i18n,
      items: items
        .filter(
          (item) =>
            item.categoryId === category.id && item.isAvailable !== false,
        )
        .map((item) => ({
          id: item.id,
          name: item.name,
          price: item.price,
          description: item.description || undefined,
          tags: item.tags as DietTag[],
          badge: item.badge || undefined,
          imageUrl: shownPhoto(item.imageUrl, platform),
          isAvailable: item.isAvailable,
          sortOrder: item.sortOrder,
          variants: item.variants.length ? item.variants : undefined,
          addons: item.addons.length ? item.addons : undefined,
          videoUrl: item.videoUrl,
          i18n: item.i18n,
        })),
    })),
  };
}
