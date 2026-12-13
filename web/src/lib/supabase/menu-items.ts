import { requireSupabase } from "@/lib/supabase/require";
import { mapMenuItemRow } from "@/lib/supabase/mappers";
import { expectAffected, throwIfError } from "@/lib/supabase/rows";
import { nowIso } from "@/lib/utils/string";
import type { MenuItemRecord } from "@/types";
import type { MenuItemInput } from "@/lib/validators/forms";

export async function listMenuItems(
  restaurantId: string,
): Promise<MenuItemRecord[]> {
  const { data, error } = await requireSupabase()
    .from("menu_items")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .order("sort_order", { ascending: true });
  throwIfError(error);
  return (data ?? [])
    .map(mapMenuItemRow)
    .sort((a, b) => a.sortOrder - b.sortOrder);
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
