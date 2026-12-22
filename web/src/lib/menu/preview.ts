import type { PreviewDish } from "@/components/shared/menu-preview";
import { shownPhoto, type Library } from "@/lib/menu/dish-photos";
import type { MenuItemRecord } from "@/types";

/** The first few dishes guests would see, for the small menu previews. */
export function toPreviewDishes(items: MenuItemRecord[], library: Library): PreviewDish[] {
  return items
    .filter((item) => item.isAvailable)
    .slice(0, 4)
    .map((item) => ({
      name: item.name,
      price: item.variants.length ? Math.min(...item.variants.map((v) => v.price)) : item.price,
      diet: item.tags.includes("non-veg") ? "non-veg" : item.tags.includes("veg") ? "veg" : undefined,
      imageUrl: shownPhoto(item.imageUrl, library),
    }));
}
