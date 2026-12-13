"use client";

import { Languages, Search } from "lucide-react";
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
  language: MenuLanguage;
  languages: MenuLanguage[];
  onLanguageChange: (lang: MenuLanguage) => void;
  t: Translate;
}

export function MenuTopBar({
  theme,
  onThemeChange,
  searchQuery,
  onSearchChange,
  showThemeSwitcher = false,
  language,
  languages,
  onLanguageChange,
  t,
}: MenuTopBarProps) {
  return (
    <div className="menu-top-bar sticky top-0 z-50 border-b border-[var(--menu-border-muted)] bg-[var(--menu-surface)]/90 px-5 py-3 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[900px] flex-wrap items-center justify-between gap-3">
        {showThemeSwitcher ? (
        <div
          className="flex items-center gap-1 rounded-full border border-[var(--menu-border-muted)] bg-[var(--menu-pill)] p-1"
          role="group"
          aria-label="Menu theme"
        >
          {MENU_THEMES.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => onThemeChange(option.id)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-sm font-semibold transition-all duration-250",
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

        {languages.length > 1 ? (
          <div className="shrink-0">
            <AppSelect
              tone="menu"
              aria-label={t("language")}
              value={language}
              onValueChange={(next) => onLanguageChange(next as MenuLanguage)}
              options={languages.map((code) => ({
                value: code,
                lang: code,
                label: MENU_LANGUAGES[code].native,
              }))}
              leading={
                <Languages
                  className="size-4 shrink-0 text-[var(--menu-accent)]"
                  aria-hidden
                />
              }
              className="h-9 w-auto rounded-full border-[var(--menu-border-muted)] pr-3 pl-3 font-semibold pointer-coarse:h-10"
              popupClassName="min-w-40"
            />
          </div>
        ) : null}

        <label className="relative min-w-[220px] flex-1">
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
            className="w-full rounded-full border border-[var(--menu-border-muted)] bg-[var(--menu-pill)] py-2 pr-4 pl-9 text-sm text-[var(--menu-text)] outline-none transition-all placeholder:text-[var(--menu-muted)] focus:border-[var(--menu-accent)] focus:shadow-[0_0_0_3px_var(--menu-accent-glow)]"
          />
        </label>
      </div>
    </div>
  );
}
