import type {
  MenuCategory,
  MenuItem,
  MenuItemChoice,
  PublicMenuData,
  TextTranslation,
  Translations,
} from "@/types";
import {
  DEFAULT_BASE_LANGUAGE,
  MAX_TRANSLATION_LENGTH,
  isMenuLanguage,
  type MenuLanguage,
} from "@/lib/i18n/languages";

type TextField = "name" | "description" | "tagline" | "badge";

const clean = (v: unknown): string | undefined => {
  if (typeof v !== "string") return undefined;
  const t = v.trim().slice(0, MAX_TRANSLATION_LENGTH);
  return t || undefined;
};

/** Key for one translated field in `src`: "name", "choice:<id>", … */
export function sourceKey(field: string, choiceId?: string): string {
  return field === "choice" ? `choice:${choiceId}` : field;
}

/**
 * Short, stable fingerprint of an original text (FNV-1a, 32-bit). Only used
 * to notice that the text changed, so collisions just mean a missed nudge.
 */
export function sourceHash(text: string): string {
  let h = 0x811c9dc5;
  const s = text.trim();
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

const SRC_HASH = /^[0-9a-z]{1,8}$/;

/** Drop empty values; undefined when nothing is left. */
export function cleanTranslation(
  raw: unknown,
  fields: TextField[],
  withChoices = false,
): TextTranslation | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const out: TextTranslation = {};
  for (const f of fields) {
    const v = clean(r[f]);
    if (v) out[f] = v;
  }
  if (withChoices && r.choices && typeof r.choices === "object") {
    const choices: Record<string, string> = {};
    for (const [id, v] of Object.entries(r.choices as Record<string, unknown>)) {
      const c = clean(v);
      if (c && id.length <= 32) choices[id] = c;
    }
    if (Object.keys(choices).length) out.choices = choices;
  }
  // Keep fingerprints only for translations that are still there.
  if (r.src && typeof r.src === "object") {
    const src: Record<string, string> = {};
    for (const [key, hash] of Object.entries(r.src as Record<string, unknown>)) {
      if (typeof hash !== "string" || !SRC_HASH.test(hash)) continue;
      const present = key.startsWith("choice:")
        ? Boolean(out.choices?.[key.slice(7)])
        : (fields as string[]).includes(key) && Boolean(out[key as TextField]);
      if (present) src[key] = hash;
    }
    if (Object.keys(src).length) out.src = src;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Read an `i18n` map from untrusted storage. */
export function parseTranslations(
  raw: unknown,
  fields: TextField[],
  withChoices = false,
): Translations | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Translations = {};
  for (const [lang, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!isMenuLanguage(lang)) continue;
    const t = cleanTranslation(value, fields, withChoices);
    if (t) out[lang] = t;
  }
  return Object.keys(out).length ? out : undefined;
}

export const RESTAURANT_FIELDS: TextField[] = ["name", "tagline"];
export const CATEGORY_FIELDS: TextField[] = ["name", "description"];
export const ITEM_FIELDS: TextField[] = ["name", "description", "badge"];

export function parseLanguageList(raw: unknown): MenuLanguage[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter(isMenuLanguage))];
}

export function baseLanguageOf(raw: unknown): MenuLanguage {
  return isMenuLanguage(raw) ? raw : DEFAULT_BASE_LANGUAGE;
}

/** Languages a guest can pick: the base first, then enabled extras. */
export function availableLanguages(menu: PublicMenuData): MenuLanguage[] {
  const base = baseLanguageOf(menu.restaurant.baseLanguage);
  const extras = parseLanguageList(menu.restaurant.languages).filter(
    (l) => l !== base,
  );
  return [base, ...extras];
}

const pick = <T extends string | undefined>(
  translated: string | undefined,
  base: T,
): T | string => translated || base;

function localizeChoices(
  choices: MenuItemChoice[] | undefined,
  t: TextTranslation | undefined,
): MenuItemChoice[] | undefined {
  if (!choices || !t?.choices) return choices;
  return choices.map((c) => ({ ...c, name: t.choices?.[c.id] || c.name }));
}

function localizeItem(item: MenuItem, lang: string): MenuItem {
  const t = item.i18n?.[lang];
  if (!t) return item;
  return {
    ...item,
    name: pick(t.name, item.name),
    description: pick(t.description, item.description),
    badge: pick(t.badge, item.badge),
    variants: localizeChoices(item.variants, t),
    addons: localizeChoices(item.addons, t),
  };
}

function localizeCategory(category: MenuCategory, lang: string): MenuCategory {
  const t = category.i18n?.[lang];
  return {
    ...category,
    name: pick(t?.name, category.name),
    description: pick(t?.description, category.description),
    items: category.items.map((item) => localizeItem(item, lang)),
  };
}

/**
 * Swap in translated text for `lang`, field by field, keeping the base text
 * wherever a translation is missing. Ids, prices and structure never change,
 * so the cart and orders work the same in every language.
 */
export function localizeMenu(
  menu: PublicMenuData,
  lang: MenuLanguage,
): PublicMenuData {
  if (lang === baseLanguageOf(menu.restaurant.baseLanguage)) return menu;
  const t = menu.restaurant.i18n?.[lang];
  return {
    restaurant: {
      ...menu.restaurant,
      name: pick(t?.name, menu.restaurant.name),
      tagline: pick(t?.tagline, menu.restaurant.tagline),
    },
    categories: menu.categories.map((c) => localizeCategory(c, lang)),
  };
}
