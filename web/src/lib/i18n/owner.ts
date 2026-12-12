/**
 * Owner dashboard translations, gettext-style: the English text is the key,
 * so English needs no dictionary and anything untranslated shows in English.
 *
 * Other languages are written the way owners actually talk — the local
 * language and script, with everyday English words kept as they are
 * ("Menu में नई dish जोड़ें"). Dictionaries load on demand, one language
 * at a time.
 *
 * `t` is a plain function (not a hook) so helpers, toasts and validation
 * messages can use it. The dashboard re-mounts when the language changes,
 * so every screen re-renders with the new dictionary.
 */
import type { MenuLanguage } from "@/lib/i18n/languages";

export type OwnerDictionary = Readonly<Record<string, string>>;
export type OwnerVars = Record<string, string | number>;

export const OWNER_LANG_KEY = "df:owner-lang";

let current: OwnerDictionary | null = null;

/** Translate dashboard text. `{name}` placeholders are filled from `vars`. */
export function t(text: string, vars?: OwnerVars): string {
  let out = current?.[text] || text;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      out = out.replaceAll(`{${name}}`, String(value));
    }
  }
  return out;
}

/** Messages that may come from the server or a validator: translate if known. */
export function tMessage(message: string | undefined | null, fallback: string): string {
  return message ? t(message) : t(fallback);
}

export function setOwnerDictionary(dict: OwnerDictionary | null): void {
  current = dict;
}

type Loader = () => Promise<{ default: OwnerDictionary }>;

export const OWNER_DICTIONARIES: Record<Exclude<MenuLanguage, "en">, Loader> = {
  hi: () => import("./owner/hi"),
  mr: () => import("./owner/mr"),
  gu: () => import("./owner/gu"),
  pa: () => import("./owner/pa"),
  bn: () => import("./owner/bn"),
  ta: () => import("./owner/ta"),
  te: () => import("./owner/te"),
  kn: () => import("./owner/kn"),
  ml: () => import("./owner/ml"),
};
