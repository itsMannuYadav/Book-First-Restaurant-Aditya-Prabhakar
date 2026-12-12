"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import type { PublicMenuData } from "@/types";
import { availableLanguages } from "@/lib/i18n/content";
import { isMenuLanguage, type MenuLanguage } from "@/lib/i18n/languages";

const STORAGE_KEY = "df:lang";

const noopSubscribe = () => () => {};

/** Guest's preference outside our state: link, last pick, then phone language. */
function readPreferred(): string {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("lang");
    if (fromUrl) return fromUrl;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) return saved;
  } catch {
    // storage blocked — fall through to the browser language
  }
  return (navigator.languages?.[0] ?? navigator.language ?? "").slice(0, 2);
}

export function useMenuLanguage(menu: PublicMenuData) {
  const languages = useMemo(() => availableLanguages(menu), [menu]);
  const base = languages[0]!;

  // Server render has no preference, so it matches the first client paint.
  const preferred = useSyncExternalStore(noopSubscribe, readPreferred, () => "");
  const [chosen, setChosen] = useState<MenuLanguage | null>(null);

  const lang: MenuLanguage =
    chosen && languages.includes(chosen)
      ? chosen
      : isMenuLanguage(preferred) && languages.includes(preferred)
        ? preferred
        : base;

  const setLanguage = useCallback((next: MenuLanguage) => {
    setChosen(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore — the choice still applies for this visit
    }
  }, []);

  return { lang, languages, setLanguage };
}
