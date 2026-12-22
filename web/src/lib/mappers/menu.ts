import type { DemoMenuJson, MenuThemeId, PublicMenuData } from "@/types";
import { DEMO_RESTAURANT_ID } from "@/features/menu-public/lib/demo-order";
import { DEFAULT_MENU_THEME } from "@/constants/menu-themes";

function toTheme(value?: string): MenuThemeId {
  const normalized = value?.toLowerCase();
  if (normalized === "dark" || normalized === "rustic" || normalized === "minimal" || normalized === "savan") {
    return normalized;
  }
  return DEFAULT_MENU_THEME;
}

export function mapDemoMenuToPublic(data: DemoMenuJson, slug = "cafe-aroma"): PublicMenuData {
  return {
    restaurant: {
      name: data.restaurant,
      slug,
      tagline: data.tagline,
      logoUrl: data.logoUrl,
      rating: data.rating,
      address: data.address,
      timing: data.timing,
      currency: data.currency ?? "₹",
      theme: toTheme(data.theme),
      // Visitors can order from the sample menu; it plays out on their phone only.
      id: DEMO_RESTAURANT_ID,
      status: "published",
      orderingEnabled: true,
      requireGuestGps: false,
      tables: ["Table 1", "Table 2", "Table 3", "Table 4", "Patio"].map((label, i) => ({
        id: `demo-${i + 1}`,
        label,
      })),
      baseLanguage: "en",
      languages: data.languages,
      i18n: data.i18n,
    },
    categories: data.categories.map((category, index) => ({
      id: `category-${index}`,
      name: category.name,
      icon: category.icon,
      description: category.description,
      sortOrder: index,
      items: category.items,
      i18n: category.i18n,
    })),
  };
}
