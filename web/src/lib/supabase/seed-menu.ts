import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabase } from "@/lib/supabase/require";
import { throwIfError } from "@/lib/supabase/rows";
import { matchDishPhoto } from "@/lib/menu/dish-photos";
import { nowIso } from "@/lib/utils/string";

const STARTER_MENU = [
  {
    name: "Starters",
    icon: "🥗",
    description: "Light bites to begin the meal.",
    items: [
      {
        name: "Tomato Soup",
        price: 160,
        description: "Classic cream of tomato with toasted croutons.",
        tags: ["veg"],
        badge: "Popular",
      },
      {
        name: "Crispy Corn",
        price: 220,
        description: "Golden fried corn tossed with spices and herbs.",
        tags: ["veg", "vegan"],
        badge: "",
      },
    ],
  },
  {
    name: "Mains",
    icon: "🍽️",
    description: "Hearty plates your guests will love.",
    items: [
      {
        name: "Paneer Butter Masala",
        price: 320,
        description: "Cottage cheese in a rich tomato-butter gravy.",
        tags: ["veg"],
        badge: "Chef's Special",
        // Shows owners that portions are supported from day one.
        variants: [
          { id: "half", name: "Half", price: 200 },
          { id: "full", name: "Full", price: 320 },
        ],
      },
      {
        name: "Butter Chicken",
        price: 380,
        description: "Tender chicken simmered in creamy makhani sauce.",
        tags: ["non-veg"],
        badge: "Popular",
      },
    ],
  },
  {
    name: "Drinks",
    icon: "☕",
    description: "Hot and cold refreshments.",
    items: [
      {
        name: "Masala Chai",
        price: 80,
        description: "House-spiced Indian tea with milk.",
        tags: ["veg"],
        badge: "",
      },
      {
        name: "Fresh Lime Soda",
        price: 120,
        description: "Sweet or salted — ask your server.",
        tags: ["veg", "vegan", "gf"],
        badge: "Healthy",
      },
    ],
  },
] as const;

const STARTER_DISH_NAMES = new Set<string>(
  STARTER_MENU.flatMap((category) => category.items.map((item) => item.name)),
);

/** A sample dish the owner hasn't edited: same name as seeded and never saved since. */
export function isSampleDish(item: {
  name: string;
  createdAt: string;
  updatedAt: string;
}): boolean {
  return STARTER_DISH_NAMES.has(item.name) && item.createdAt === item.updatedAt;
}

/**
 * Creates a few sample categories + dishes so new owners see a working menu
 * immediately. Works with the browser client (owner) or the server client.
 */
export async function seedStarterMenuWith(
  db: SupabaseClient,
  restaurantId: string,
): Promise<void> {
  const existing = await db
    .from("categories")
    .select("id")
    .eq("restaurant_id", restaurantId)
    .limit(1);
  throwIfError(existing.error);
  if ((existing.data ?? []).length > 0) return;

  const timestamp = nowIso();
  const categoryRows = STARTER_MENU.map((category, index) => ({
    id: crypto.randomUUID(),
    restaurant_id: restaurantId,
    name: category.name,
    icon: category.icon,
    description: category.description,
    is_visible: true,
    sort_order: index,
    created_at: timestamp,
    updated_at: timestamp,
  }));
  const inserted = await db.from("categories").insert(categoryRows);
  throwIfError(inserted.error);

  const itemRows = STARTER_MENU.flatMap((category, categoryIndex) =>
    category.items.map((item, itemIndex) => ({
      id: crypto.randomUUID(),
      restaurant_id: restaurantId,
      category_id: categoryRows[categoryIndex]!.id,
      name: item.name,
      description: item.description,
      price: item.price,
      image_url: matchDishPhoto(item.name, item.tags)?.url ?? "",
      tags: [...item.tags],
      badge: item.badge,
      is_available: true,
      variants: "variants" in item ? item.variants.map((v) => ({ ...v })) : [],
      addons: [],
      video_url: "",
      sort_order: itemIndex,
      created_at: timestamp,
      updated_at: timestamp,
    })),
  );
  const items = await db.from("menu_items").insert(itemRows);
  throwIfError(items.error);
}

export async function seedStarterMenu(restaurantId: string): Promise<void> {
  await seedStarterMenuWith(requireSupabase(), restaurantId);
}
