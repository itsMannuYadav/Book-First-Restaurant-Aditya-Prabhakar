import { requireSupabase } from "@/lib/supabase/require";
import { mapMenuItemRow } from "@/lib/supabase/mappers";
import { expectAffected, throwIfError } from "@/lib/supabase/rows";
import { nowIso } from "@/lib/utils/string";
import type { MenuItemRecord } from "@/types";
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

export async function createMenuItem(
  restaurantId: string,
  input: MenuItemInput,
  sortOrder: number,
): Promise<MenuItemRecord> {
  const timestamp = nowIso();
  const { data, error } = await requireSupabase()
    .from("menu_items")
    .insert({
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
    })
    .select()
    .single();
  throwIfError(error);
  return mapMenuItemRow(data);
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

/** Quick price change from the item list. */
export async function setMenuItemPrice(id: string, price: number): Promise<void> {
  const result = await requireSupabase()
    .from("menu_items")
    .update({ price, updated_at: nowIso() })
    .eq("id", id)
    .select("id");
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
