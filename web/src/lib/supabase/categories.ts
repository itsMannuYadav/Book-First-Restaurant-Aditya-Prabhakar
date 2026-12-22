import { requireSupabase } from "@/lib/supabase/require";
import { mapCategoryRow } from "@/lib/supabase/mappers";
import { expectAffected, throwIfError } from "@/lib/supabase/rows";
import { nowIso } from "@/lib/utils/string";
import type { Category } from "@/types";
import type { CategoryInput } from "@/lib/validators/forms";

export async function listCategories(
  restaurantId: string,
): Promise<Category[]> {
  const { data, error } = await requireSupabase()
    .from("categories")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .order("sort_order", { ascending: true });
  throwIfError(error);
  return (data ?? [])
    .map(mapCategoryRow)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function createCategory(
  restaurantId: string,
  input: CategoryInput,
  sortOrder: number,
): Promise<Category> {
  const timestamp = nowIso();
  const { data, error } = await requireSupabase()
    .from("categories")
    .insert({
      restaurant_id: restaurantId,
      name: input.name,
      icon: input.icon ?? "",
      description: input.description ?? "",
      is_visible: input.isVisible,
      sort_order: sortOrder,
      created_at: timestamp,
      updated_at: timestamp,
    })
    .select()
    .single();
  throwIfError(error);
  return mapCategoryRow(data);
}

export async function updateCategory(
  id: string,
  input: CategoryInput,
): Promise<void> {
  const result = await requireSupabase()
    .from("categories")
    .update({
      name: input.name,
      icon: input.icon ?? "",
      description: input.description ?? "",
      is_visible: input.isVisible,
      updated_at: nowIso(),
    })
    .eq("id", id)
    .select("id");
  expectAffected(result);
}

/** Shows or hides a section for guests; a shared one only at this branch. */
export async function setCategoryVisible(id: string, isVisible: boolean): Promise<void> {
  const result = await requireSupabase()
    .from("categories")
    .update({ is_visible: isVisible, updated_at: nowIso() })
    .eq("id", id)
    .select("id");
  expectAffected(result);
}

export async function deleteCategory(id: string): Promise<void> {
  const result = await requireSupabase()
    .from("categories")
    .delete()
    .eq("id", id)
    .select("id");
  expectAffected(result);
}
