import { requireSupabase } from "@/lib/supabase/require";
import { expectAffected, throwIfError } from "@/lib/supabase/rows";
import { nowIso } from "@/lib/utils/string";
import {
  CATEGORY_FIELDS,
  ITEM_FIELDS,
  RESTAURANT_FIELDS,
  cleanTranslation,
} from "@/lib/i18n/content";
import {
  MENU_LANGUAGE_CODES,
  isMenuLanguage,
  type MenuLanguage,
} from "@/lib/i18n/languages";
import type { TextTranslation } from "@/types";

export async function updateMenuLanguages(
  restaurantId: string,
  baseLanguage: MenuLanguage,
  languages: MenuLanguage[],
): Promise<void> {
  const extras = MENU_LANGUAGE_CODES.filter(
    (l) => l !== baseLanguage && languages.includes(l),
  );
  const result = await requireSupabase()
    .from("restaurants")
    .update({
      base_language: baseLanguage,
      menu_languages: extras,
      updated_at: nowIso(),
    })
    .eq("id", restaurantId)
    .select("id");
  expectAffected(result);
}

export interface LanguageTranslations {
  restaurant?: TextTranslation;
  categories: Record<string, TextTranslation | undefined>;
  items: Record<string, TextTranslation | undefined>;
}

/**
 * Save every translation for one language in one transaction. Each row's
 * `i18n.<lang>` is replaced as a whole (empty → removed); other languages
 * are untouched.
 */
export async function saveLanguageTranslations(
  restaurantId: string,
  lang: MenuLanguage,
  data: LanguageTranslations,
): Promise<void> {
  if (!isMenuLanguage(lang)) throw new Error("Unsupported language");

  // `undefined` would vanish from JSON — send explicit nulls to mean "remove".
  const categories: Record<string, TextTranslation | null> = {};
  for (const [id, t] of Object.entries(data.categories)) {
    categories[id] = cleanTranslation(t, CATEGORY_FIELDS) ?? null;
  }
  const items: Record<string, TextTranslation | null> = {};
  for (const [id, t] of Object.entries(data.items)) {
    items[id] = cleanTranslation(t, ITEM_FIELDS, true) ?? null;
  }

  const { error } = await requireSupabase().rpc("save_language_translations", {
    p_restaurant_id: restaurantId,
    p_lang: lang,
    p_restaurant: cleanTranslation(data.restaurant, RESTAURANT_FIELDS) ?? null,
    p_categories: categories,
    p_items: items,
  });
  throwIfError(error);
}
