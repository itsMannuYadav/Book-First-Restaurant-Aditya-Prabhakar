/**
 * Languages a menu can be shown in. The menu's own text (as typed by the
 * owner) is the base language; others are stored translations.
 */
export const MENU_LANGUAGES = {
  en: { name: "English", native: "English" },
  hi: { name: "Hindi", native: "हिन्दी" },
  mr: { name: "Marathi", native: "मराठी" },
  gu: { name: "Gujarati", native: "ગુજરાતી" },
  pa: { name: "Punjabi", native: "ਪੰਜਾਬੀ" },
  bn: { name: "Bengali", native: "বাংলা" },
  ta: { name: "Tamil", native: "தமிழ்" },
  te: { name: "Telugu", native: "తెలుగు" },
  kn: { name: "Kannada", native: "ಕನ್ನಡ" },
  ml: { name: "Malayalam", native: "മലയാളം" },
} as const;

export type MenuLanguage = keyof typeof MENU_LANGUAGES;

export const MENU_LANGUAGE_CODES = Object.keys(MENU_LANGUAGES) as MenuLanguage[];

export const DEFAULT_BASE_LANGUAGE: MenuLanguage = "en";

/** Longest translated value we store (descriptions included). */
export const MAX_TRANSLATION_LENGTH = 400;

export function isMenuLanguage(value: unknown): value is MenuLanguage {
  return typeof value === "string" && value in MENU_LANGUAGES;
}
