import { listCategories } from "@/lib/supabase/categories";
import { listMenuItems } from "@/lib/supabase/menu-items";
import { getRestaurantBySlug } from "@/lib/supabase/restaurants";
import { shownPhoto } from "@/lib/menu/dish-photos";
import { loadPlatform } from "@/lib/platform/use-platform";
import { slugify } from "@/lib/utils/string";
import type { Category, DietTag, MenuItemRecord, PublicMenuData } from "@/types";

export async function getPublicMenuBySlug(
  slug: string,
): Promise<PublicMenuData | null> {
  // Loaded alongside, so the menu never flashes a photo or look we took down.
  const [restaurant, platform] = await Promise.all([
    getRestaurantBySlug(slugify(slug) || slug),
    loadPlatform(),
  ]);
  if (!restaurant) return null;
  if (restaurant.status === "archived") return null;
  // Owners without the `menu` module have no public page. This mirrors the
  // owner's `modules.menu` onto the (publicly readable) restaurant doc; it is
  // kept in sync by the admin cascade and on every owner sign-in.
  if (restaurant.menuPublicEnabled === false) return null;

  let categories: Category[] = [];
  let items: MenuItemRecord[] = [];

  try {
    [categories, items] = await Promise.all([
      listCategories(restaurant.id),
      listMenuItems(restaurant.id),
    ]);
  } catch {
    categories = [];
    items = [];
  }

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
        .map((t) => ({ id: t.id, label: t.label })),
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
