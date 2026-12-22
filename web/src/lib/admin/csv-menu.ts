import { getServiceClient } from "@/lib/supabase/server";
import { throwIfError } from "@/lib/supabase/rows";
import { nowIso } from "@/lib/utils/string";
import {
  adminListCategories,
  adminListMenuItems,
} from "@/lib/admin/server";
import { matchDishPhoto } from "@/lib/menu/dish-photos";
import { cachedServerSettings } from "@/lib/platform/server";
import { parseMenuCsv } from "@/lib/admin/csv-menu-shared";

export {
  CSV_MENU_HEADERS,
  CSV_MENU_TEMPLATE,
  buildMenuCsv,
  parseMenuCsv,
} from "@/lib/admin/csv-menu-shared";

const CHUNK = 400;

export async function importMenuCsv(input: {
  restaurantId: string;
  csvText: string;
  mode: "append" | "replace";
}): Promise<{
  createdCategories: number;
  createdItems: number;
  deletedItems: number;
  errors: Array<{ rowNumber: number; message: string }>;
}> {
  const { rows, errors } = parseMenuCsv(input.csvText);
  if (errors.length > 0 && rows.length === 0) {
    return {
      createdCategories: 0,
      createdItems: 0,
      deletedItems: 0,
      errors,
    };
  }

  const db = getServiceClient();
  const categories = await adminListCategories(input.restaurantId);
  const categoryIdByName = new Map(
    categories.map((c) => [c.name.trim().toLowerCase(), c.id]),
  );

  let createdCategories = 0;
  const neededNames = [...new Set(rows.map((r) => r.category.trim()))];
  for (const name of neededNames) {
    const key = name.toLowerCase();
    if (categoryIdByName.has(key)) continue;
    const timestamp = nowIso();
    const { data, error } = await db
      .from("categories")
      .insert({
        restaurant_id: input.restaurantId,
        name,
        icon: "",
        description: "",
        is_visible: true,
        sort_order: categories.length + createdCategories,
        created_at: timestamp,
        updated_at: timestamp,
      })
      .select("id")
      .single();
    throwIfError(error);
    categoryIdByName.set(key, String((data as { id: string }).id));
    createdCategories += 1;
  }

  let deletedItems = 0;
  if (input.mode === "replace") {
    const existingItems = await adminListMenuItems(input.restaurantId);
    const categoryIds = new Set(
      neededNames
        .map((n) => categoryIdByName.get(n.toLowerCase()))
        .filter(Boolean),
    );
    const toDelete = existingItems
      .filter((item) => categoryIds.has(item.categoryId))
      .map((item) => item.id);
    for (let i = 0; i < toDelete.length; i += CHUNK) {
      const { error } = await db
        .from("menu_items")
        .delete()
        .in("id", toDelete.slice(i, i + CHUNK));
      throwIfError(error);
    }
    deletedItems = toDelete.length;
  }

  const existingItems = await adminListMenuItems(input.restaurantId);
  let sortBase = existingItems.length;
  const timestamp = nowIso();
  const library = await cachedServerSettings();
  const inserts: Record<string, unknown>[] = [];

  for (const row of rows) {
    const categoryId = categoryIdByName.get(row.category.trim().toLowerCase());
    if (!categoryId) {
      errors.push({
        rowNumber: row.rowNumber,
        message: `Category not found: ${row.category}`,
      });
      continue;
    }
    inserts.push({
      restaurant_id: input.restaurantId,
      category_id: categoryId,
      name: row.name.trim(),
      description: row.description ?? "",
      price: row.price,
      image_url: matchDishPhoto(row.name, row.tagList, library)?.url ?? "",
      tags: row.tagList,
      badge: row.badge ?? "",
      is_available: row.available,
      sort_order: row.sort ?? sortBase,
      created_at: timestamp,
      updated_at: timestamp,
    });
    sortBase += 1;
  }

  for (let i = 0; i < inserts.length; i += CHUNK) {
    const { error } = await db.from("menu_items").insert(inserts.slice(i, i + CHUNK));
    throwIfError(error);
  }

  return {
    createdCategories,
    createdItems: inserts.length,
    deletedItems,
    errors,
  };
}
