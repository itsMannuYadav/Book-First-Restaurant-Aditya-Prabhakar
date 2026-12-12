"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { Languages } from "lucide-react";
import {
  MENU_LANGUAGES,
  MENU_LANGUAGE_CODES,
  isMenuLanguage,
  type MenuLanguage,
} from "@/lib/i18n/languages";
import {
  OWNER_DICTIONARIES,
  OWNER_LANG_KEY,
  setOwnerDictionary,
  t,
  type OwnerDictionary,
} from "@/lib/i18n/owner";
import { cn } from "@/lib/utils";

const CHANGE_EVENT = "df:owner-lang-change";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readStored(): MenuLanguage {
  try {
    const value = window.localStorage.getItem(OWNER_LANG_KEY);
    return isMenuLanguage(value) ? value : "en";
  } catch {
    return "en";
  }
}

const OwnerLanguageContext = createContext<{
  lang: MenuLanguage;
  setLang: (lang: MenuLanguage) => void;
}>({ lang: "en", setLang: () => {} });

/**
 * Loads the owner's dashboard language and re-mounts the dashboard when it
 * changes. Renders nothing until the language is known (client only), so
 * the dashboard never flashes in English first.
 */
export function OwnerLanguageProvider({ children }: { children: React.ReactNode }) {
  // null on the server and during hydration.
  const wanted = useSyncExternalStore<MenuLanguage | null>(
    subscribe,
    readStored,
    () => null,
  );
  const [loaded, setLoaded] = useState<{ lang: MenuLanguage; dict: OwnerDictionary } | null>(
    null,
  );

  useEffect(() => {
    if (!wanted || wanted === "en" || loaded?.lang === wanted) return;
    let active = true;
    OWNER_DICTIONARIES[wanted]()
      .then((mod) => {
        if (active) setLoaded({ lang: wanted, dict: mod.default });
      })
      .catch(() => {
        // Couldn't load the dictionary (offline?) — fall back to English.
        if (active) setLoaded({ lang: wanted, dict: {} });
      });
    return () => {
      active = false;
    };
  }, [wanted, loaded?.lang]);

  // Leaving the dashboard (e.g. to the admin area): shared parts go back to English.
  useEffect(() => () => setOwnerDictionary(null), []);

  const setLang = useCallback((lang: MenuLanguage) => {
    try {
      window.localStorage.setItem(OWNER_LANG_KEY, lang);
    } catch {
      // Storage blocked: the choice still applies until reload.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  const ready = wanted === "en" || (wanted !== null && loaded?.lang === wanted);
  const lang: MenuLanguage = ready && wanted ? wanted : "en";
  // Set before children render so every `t()` call sees this language.
  setOwnerDictionary(lang === "en" ? null : (loaded?.dict ?? null));

  return (
    <OwnerLanguageContext.Provider value={{ lang, setLang }}>
      {ready ? (
        <div key={lang} lang={lang} className="contents">
          {children}
        </div>
      ) : null}
    </OwnerLanguageContext.Provider>
  );
}

export function useOwnerLanguage() {
  return useContext(OwnerLanguageContext);
}

/** Compact language picker for the dashboard sidebar. */
export function OwnerLanguageSelect({ className }: { className?: string }) {
  const { lang, setLang } = useOwnerLanguage();
  return (
    <label className={cn("flex items-center gap-2 px-2 text-xs text-[#7a7164]", className)}>
      <Languages className="size-4 shrink-0" aria-hidden />
      <span className="sr-only">{t("Dashboard language")}</span>
      <select
        value={lang}
        onChange={(e) => {
          const next = e.target.value;
          if (isMenuLanguage(next)) setLang(next);
        }}
        className="h-8 min-w-0 flex-1 rounded-lg border border-[#14110e]/10 bg-white px-2 text-sm text-[#14110e]"
      >
        {MENU_LANGUAGE_CODES.map((code) => (
          <option key={code} value={code} lang={code}>
            {MENU_LANGUAGES[code].native}
          </option>
        ))}
      </select>
    </label>
  );
}
