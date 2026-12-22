"use client";

import { Languages, Moon, Search, Sun, Volume2, VolumeX } from "lucide-react";
import { menuSounds, setMenuSound, useMenuSound } from "@/lib/sounds/menu-sounds";
import { MENU_LANGUAGES, type MenuLanguage } from "@/lib/i18n/languages";
import type { Translate } from "@/lib/i18n/ui-strings";
import { MENU_THEMES } from "@/constants/menu-themes";
import type { MenuThemeId } from "@/types";
import { cn } from "@/lib/utils";
import { AppSelect } from "@/components/ui/app-select";

interface MenuTopBarProps {
  theme: MenuThemeId;
  onThemeChange: (theme: MenuThemeId) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  /** Off for real restaurants: guests see the theme the owner chose. */
  showThemeSwitcher?: boolean;
  /** The menu is in a light theme right now. */
  isLight: boolean;
  onToggleLight: () => void;
  language: MenuLanguage;
  languages: MenuLanguage[];
  onLanguageChange: (lang: MenuLanguage) => void;
  t: Translate;
}

const ICON_BUTTON =
  "grid size-10 shrink-0 place-items-center rounded-full border border-[var(--menu-border-muted)] bg-[var(--menu-pill)] text-[var(--menu-text)] transition-colors hover:border-[var(--menu-accent)] hover:text-[var(--menu-accent)]";

/**
 * One row on every screen: search takes the space, language and the
 * light / dark switch sit beside it as compact buttons.
 */
export function MenuTopBar({
  theme,
  onThemeChange,
  searchQuery,
  onSearchChange,
  showThemeSwitcher = false,
  isLight,
  onToggleLight,
  language,
  languages,
  onLanguageChange,
  t,
}: MenuTopBarProps) {
  const soundOn = useMenuSound();
  return (
    <div className="menu-top-bar sticky top-0 z-50 border-b border-[var(--menu-border-muted)] bg-[var(--menu-surface)]/90 px-4 py-2.5 backdrop-blur-xl sm:px-5">
      <div className="mx-auto flex max-w-[900px] flex-col gap-2.5">
        {showThemeSwitcher ? (
          <div
            className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[var(--menu-border-muted)] bg-[var(--menu-pill)] p-1 [scrollbar-width:none]"
            role="group"
            aria-label="Menu theme"
          >
            {MENU_THEMES.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => onThemeChange(option.id)}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-all duration-250",
                  theme === option.id
                    ? "bg-[image:var(--menu-pill-active)] text-[var(--menu-pill-active-text)] shadow-md"
                    : "text-[var(--menu-muted)] hover:text-[var(--menu-text)]",
                )}
                aria-pressed={theme === option.id}
              >
                {option.label}
              </button>
            ))}
          </div>
        ) : null}

        <div className="flex items-center gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">{t("searchLabel")}</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[var(--menu-muted)]"
              aria-hidden
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder={t("search")}
              className="h-10 w-full rounded-full border border-[var(--menu-border-muted)] bg-[var(--menu-pill)] pr-4 pl-9 text-sm text-[var(--menu-text)] outline-none transition-all placeholder:text-[var(--menu-muted)] focus:border-[var(--menu-accent)] focus:shadow-[0_0_0_3px_var(--menu-accent-glow)]"
            />
          </label>

          {languages.length > 1 ? (
            <AppSelect
              tone="menu"
              aria-label={t("language")}
              value={language}
              onValueChange={(next) => onLanguageChange(next as MenuLanguage)}
              options={languages.map((code) => ({
                value: code,
                lang: code,
                // Full name in the list, short code on the button.
                label: <span>{MENU_LANGUAGES[code].native}</span>,
                text: code.toUpperCase(),
              }))}
              leading={
                <Languages
                  className="size-4 shrink-0 text-[var(--menu-accent)]"
                  aria-hidden
                />
              }
              className="h-10 w-auto shrink-0 gap-1.5 rounded-full border-[var(--menu-border-muted)] pr-2.5 pl-3 font-semibold pointer-coarse:h-10"
              popupClassName="min-w-44"
            />
          ) : null}

          <button
            type="button"
            onClick={() => {
              setMenuSound(!soundOn);
              if (!soundOn) menuSounds.add();
            }}
            aria-label={soundOn ? t("soundOff") : t("soundOn")}
            title={soundOn ? t("soundOff") : t("soundOn")}
            className={ICON_BUTTON}
          >
            {soundOn ? (
              <Volume2 className="size-[18px]" aria-hidden />
            ) : (
              <VolumeX className="size-[18px]" aria-hidden />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleLight}
            aria-label={isLight ? t("darkMode") : t("lightMode")}
            title={isLight ? t("darkMode") : t("lightMode")}
            className={ICON_BUTTON}
          >
            {isLight ? (
              <Moon className="size-[18px]" aria-hidden />
            ) : (
              <Sun className="size-[18px]" aria-hidden />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
