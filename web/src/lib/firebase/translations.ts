import { deleteField, doc, updateDoc, writeBatch } from "firebase/firestore";
import { requireFirebase } from "@/lib/firebase/require";
import { COLLECTIONS } from "@/lib/firebase/collections";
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

/** Firestore allows 500 writes per batch; stay well under. */
const BATCH_SIZE = 400;

export async function updateMenuLanguages(
  restaurantId: string,
  baseLanguage: MenuLanguage,
  languages: MenuLanguage[],
): Promise<void> {
  const { db } = requireFirebase();
  const extras = MENU_LANGUAGE_CODES.filter(
    (l) => l !== baseLanguage && languages.includes(l),
  );
  await updateDoc(doc(db, COLLECTIONS.restaurants, restaurantId), {
    baseLanguage,
    menuLanguages: extras,
    updatedAt: nowIso(),
  });
}

export interface LanguageTranslations {
  restaurant?: TextTranslation;
  categories: Record<string, TextTranslation | undefined>;
  items: Record<string, TextTranslation | undefined>;
}

/**
 * Save every translation for one language. Each document's `i18n.<lang>` is
 * replaced as a whole (empty → removed); other languages are untouched.
 */
export async function saveLanguageTranslations(
  restaurantId: string,
  lang: MenuLanguage,
  data: LanguageTranslations,
): Promise<void> {
  if (!isMenuLanguage(lang)) throw new Error("Unsupported language");
  const { db } = requireFirebase();
  const field = `i18n.${lang}`;
  const timestamp = nowIso();

  const writes: Array<{ ref: ReturnType<typeof doc>; value: unknown }> = [
    {
      ref: doc(db, COLLECTIONS.restaurants, restaurantId),
      value: cleanTranslation(data.restaurant, RESTAURANT_FIELDS),
    },
    ...Object.entries(data.categories).map(([id, t]) => ({
      ref: doc(db, COLLECTIONS.categories, id),
      value: cleanTranslation(t, CATEGORY_FIELDS),
    })),
    ...Object.entries(data.items).map(([id, t]) => ({
      ref: doc(db, COLLECTIONS.menuItems, id),
      value: cleanTranslation(t, ITEM_FIELDS, true),
    })),
  ];

  for (let i = 0; i < writes.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    for (const { ref, value } of writes.slice(i, i + BATCH_SIZE)) {
      batch.update(ref, {
        [field]: value ?? deleteField(),
        updatedAt: timestamp,
      });
    }
    await batch.commit();
  }
}
