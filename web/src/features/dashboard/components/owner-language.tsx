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
import { LoadingScreen } from "@/components/shared/load-problem";
import { AppSelect } from "@/components/ui/app-select";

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
 * changes. Shows only a grey placeholder until the language is known (client
 * only), so the dashboard never flashes in English first.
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
    // English now beats nothing at all on a very slow connection.
    const limit = window.setTimeout(() => {
      active = false;
      setLoaded({ lang: wanted, dict: {} });
    }, 10_000);
    OWNER_DICTIONARIES[wanted]()
      .then((mod) => {
        if (active) setLoaded({ lang: wanted, dict: mod.default });
      })
      .catch(() => {
        // Couldn't load the dictionary (offline?) — fall back to English.
        if (active) setLoaded({ lang: wanted, dict: {} });
      })
      .finally(() => window.clearTimeout(limit));
    return () => {
      active = false;
      window.clearTimeout(limit);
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
      ) : (
        <LoadingScreen />
      )}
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
    <div className={cn("flex items-center gap-2 px-2 text-xs text-muted-foreground", className)}>
      <Languages className="size-4 shrink-0" aria-hidden />
      <AppSelect
        aria-label={t("Dashboard language")}
        size="sm"
        value={lang}
        onValueChange={(next) => {
          if (isMenuLanguage(next)) setLang(next);
        }}
        options={MENU_LANGUAGE_CODES.map((code) => ({
          value: code,
          lang: code,
          label: MENU_LANGUAGES[code].native,
        }))}
        className="flex-1"
      />
    </div>
  );
}
