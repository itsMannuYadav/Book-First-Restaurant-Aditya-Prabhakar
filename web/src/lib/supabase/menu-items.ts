import { requireSupabase } from "@/lib/supabase/require";
import { mapMenuItemRow } from "@/lib/supabase/mappers";
import { expectAffected, throwIfError } from "@/lib/supabase/rows";
import { nowIso } from "@/lib/utils/string";
import type { MenuItemChoice, MenuItemRecord } from "@/types";
import type { MenuItemInput } from "@/lib/validators/forms";

export async function listMenuItems(
  restaurantId: string,
): Promise<MenuItemRecord[]> {
  const db = requireSupabase();
  // A dish's sort_order is its place inside its category, so sort by the
  // category's place first — otherwise every category's first dish comes
  // before any category's second dish and the list looks shuffled.
  const [items, categories] = await Promise.all([
    db
      .from("menu_items")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("sort_order", { ascending: true }),
    db
      .from("categories")
      .select("id, sort_order")
      .eq("restaurant_id", restaurantId),
  ]);
  throwIfError(items.error);
  throwIfError(categories.error);

  const categoryRank = new Map(
    (categories.data ?? []).map((c) => [String(c.id), Number(c.sort_order) || 0]),
  );
  // Dishes whose category was deleted go last.
  const rankOf = (categoryId: string) =>
    categoryRank.get(categoryId) ?? Number.MAX_SAFE_INTEGER;

  return (items.data ?? [])
    .map(mapMenuItemRow)
    .sort(
      (a, b) =>
        rankOf(a.categoryId) - rankOf(b.categoryId) ||
        a.sortOrder - b.sortOrder ||
        a.name.localeCompare(b.name),
    );
}

function newItemRow(restaurantId: string, input: MenuItemInput, sortOrder: number, timestamp: string) {
  return {
    restaurant_id: restaurantId,
    category_id: input.categoryId,
    name: input.name,
    description: input.description ?? "",
    price: input.price,
    image_url: input.imageUrl ?? "",
    tags: input.tags,
    badge: input.badge ?? "",
    is_available: input.isAvailable,
    variants: input.variants,
    addons: input.addons,
    video_url: input.videoUrl ?? "",
    sort_order: sortOrder,
    created_at: timestamp,
    updated_at: timestamp,
  };
}

export async function createMenuItem(
  restaurantId: string,
  input: MenuItemInput,
  sortOrder: number,
): Promise<MenuItemRecord> {
  const { data, error } = await requireSupabase()
    .from("menu_items")
    .insert(newItemRow(restaurantId, input, sortOrder, nowIso()))
    .select()
    .single();
  throwIfError(error);
  return mapMenuItemRow(data);
}

/** Adds many dishes in one request: either all of them are saved or none are. */
export async function createMenuItems(
  restaurantId: string,
  inputs: MenuItemInput[],
  firstSortOrder: number,
): Promise<void> {
  if (!inputs.length) return;
  const timestamp = nowIso();
  const { error } = await requireSupabase()
    .from("menu_items")
    .insert(inputs.map((input, i) => newItemRow(restaurantId, input, firstSortOrder + i, timestamp)));
  throwIfError(error);
}

export async function updateMenuItem(
  id: string,
  input: MenuItemInput,
): Promise<void> {
  const result = await requireSupabase()
    .from("menu_items")
    .update({
      category_id: input.categoryId,
      name: input.name,
      description: input.description ?? "",
      price: input.price,
      tags: input.tags,
      badge: input.badge ?? "",
      is_available: input.isAvailable,
      image_url: input.imageUrl ?? "",
      variants: input.variants,
      addons: input.addons,
      video_url: input.videoUrl ?? "",
      updated_at: nowIso(),
    })
    .eq("id", id)
    .select("id");
  expectAffected(result);
}

export async function deleteMenuItem(id: string): Promise<void> {
  const result = await requireSupabase()
    .from("menu_items")
    .delete()
    .eq("id", id)
    .select("id");
  expectAffected(result);
}

export async function deleteMenuItems(ids: string[]): Promise<void> {
  const result = await requireSupabase()
    .from("menu_items")
    .delete()
    .in("id", ids)
    .select("id");
  expectAffected(result);
}

/** Adds a photo to dishes that have none. Never replaces one an owner added meanwhile. */
export async function addMissingPhotos(
  photos: ReadonlyArray<{ id: string; url: string }>,
): Promise<void> {
  const db = requireSupabase();
  const byUrl = new Map<string, string[]>();
  for (const { id, url } of photos) byUrl.set(url, [...(byUrl.get(url) ?? []), id]);
  const jobs = [...byUrl];
  // A few at a time: a long menu shouldn't open a hundred requests at once.
  for (let i = 0; i < jobs.length; i += 6) {
    const results = await Promise.all(
      jobs
        .slice(i, i + 6)
        .map(([url, ids]) =>
          db.from("menu_items").update({ image_url: url, updated_at: nowIso() }).in("id", ids).eq("image_url", ""),
        ),
    );
    for (const { error } of results) throwIfError(error);
  }
}

/** Quick price change from the item list. */
export async function setMenuItemPrice(id: string, price: number): Promise<void> {
  const result = await requireSupabase()
    .from("menu_items")
    .update({ price, updated_at: nowIso() })
    .eq("id", id)
    .select("id");
  expectAffected(result);
}

/** This branch's prices for a dish it shares with other branches. */
export async function setMenuItemPrices(
  id: string,
  prices: { price: number; variants: MenuItemChoice[]; addons: MenuItemChoice[] },
): Promise<void> {
  const result = await requireSupabase()
    .from("menu_items")
    .update({ ...prices, updated_at: nowIso() })
    .eq("id", id)
    .select("id");
  expectAffected(result);
}

/** Shared dishes this branch doesn't sell. */
export async function listSkippedDishes(restaurantId: string): Promise<{ id: string; name: string }[]> {
  const { data, error } = await requireSupabase()
    .from("menu_skips")
    .select("dish_id, name")
    .eq("restaurant_id", restaurantId)
    .order("name");
  throwIfError(error);
  return (data ?? []).map((row) => ({ id: String(row.dish_id), name: String(row.name) }));
}

/** Sells a shared dish here again; the database puts it back on the menu. */
export async function sellDishAgain(restaurantId: string, dishId: string): Promise<void> {
  const result = await requireSupabase()
    .from("menu_skips")
    .delete()
    .eq("restaurant_id", restaurantId)
    .eq("dish_id", dishId)
    .select("dish_id");
  expectAffected(result);
}

/** One-tap sold out / back in stock from the item list. */
export async function setMenuItemAvailability(
  id: string,
  isAvailable: boolean,
): Promise<void> {
  const result = await requireSupabase()
    .from("menu_items")
    .update({ is_available: isAvailable, updated_at: nowIso() })
    .eq("id", id)
    .select("id");
  expectAffected(result);
}
