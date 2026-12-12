"use client";

import { useCallback, useMemo, useState } from "react";
import type { MenuItem, PublicMenuData } from "@/types";
import { usePublicMenu } from "@/features/menu-public/hooks/use-public-menu";
import { useMenuLanguage } from "@/features/menu-public/hooks/use-menu-language";
import { localizeMenu } from "@/lib/i18n/content";
import { getTranslator } from "@/lib/i18n/ui-strings";
import { useTrackMenuView } from "@/features/menu-public/hooks/use-track-menu-view";
import { MenuTopBar } from "@/features/menu-public/components/menu-top-bar";
import { MenuHero } from "@/features/menu-public/components/menu-hero";
import { DietFilterPills } from "@/features/menu-public/components/diet-filter-pills";
import { CategoryNav } from "@/features/menu-public/components/category-nav";
import { CategorySection } from "@/features/menu-public/components/category-section";
import { SelectionBar } from "@/features/menu-public/components/selection-bar";
import { createOrderLineLocalizer } from "@/features/menu-public/lib/order-copy";
import { SavanOverlay } from "@/features/menu-public/components/savan-overlay";
import { MenuFooter } from "@/features/menu-public/components/menu-footer";
import { ItemOptionsSheet } from "@/features/menu-public/components/item-options-sheet";
import { DishVideoSheet } from "@/features/menu-public/components/dish-video-sheet";
import { WhatsAppButton } from "@/features/menu-public/components/whatsapp-button";

interface PublicMenuViewProps {
  menu: PublicMenuData;
  /** The sample menu: guests may preview every theme and see a sign-up prompt. */
  isDemo?: boolean;
}

export function PublicMenuView({
  menu: sourceMenu,
  isDemo = false,
}: PublicMenuViewProps) {
  const { lang, languages, setLanguage } = useMenuLanguage(sourceMenu);
  const menu = useMemo(() => localizeMenu(sourceMenu, lang), [sourceMenu, lang]);
  const t = useMemo(() => getTranslator(lang), [lang]);
  const localizeLine = useMemo(
    () => createOrderLineLocalizer(menu.categories),
    [menu.categories],
  );

  const {
    theme,
    setTheme,
    dietFilter,
    setDietFilter,
    searchQuery,
    setSearchQuery,
    filteredCategories,
    quantityByItem,
    selectionLines,
    selectionCount,
    selectionTotal,
    addItem,
    incrementLine,
    decrementLine,
    clearSelection,
    isSelectionOpen,
    setIsSelectionOpen,
  } = usePublicMenu(menu);

  const [optionsItem, setOptionsItem] = useState<MenuItem | null>(null);
  const closeOptions = useCallback(() => setOptionsItem(null), []);
  const [videoItem, setVideoItem] = useState<MenuItem | null>(null);
  const closeVideo = useCallback(() => setVideoItem(null), []);

  const { restaurant } = menu;
  useTrackMenuView(
    restaurant.id,
    !isDemo && restaurant.status === "published",
  );
  const canOrder = Boolean(restaurant.orderingEnabled);

  return (
    <div
      lang={lang}
      data-menu-theme={theme}
      className={`menu-shell relative min-h-screen bg-[var(--menu-page)] text-[var(--menu-text)] transition-colors duration-350 overflow-hidden ${canOrder ? "pb-36" : "pb-10"}`}
    >
      {theme === "savan" && <SavanOverlay />}
      <MenuTopBar
        theme={theme}
        onThemeChange={setTheme}
        showThemeSwitcher={isDemo}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        language={lang}
        languages={languages}
        onLanguageChange={setLanguage}
        t={t}
      />

      <MenuHero
        name={restaurant.name}
        tagline={restaurant.tagline}
        logoUrl={restaurant.logoUrl}
        coverUrl={restaurant.coverUrl}
        rating={restaurant.rating}
        timing={restaurant.timing}
        address={restaurant.address}
      />

      <DietFilterPills value={dietFilter} onChange={setDietFilter} t={t} />
      <CategoryNav categories={filteredCategories} />

      <main className="mx-auto mt-6 max-w-[900px] px-5">
        {filteredCategories.length === 0 ? (
          <p className="px-5 py-10 text-center text-[1.05rem] text-[var(--menu-muted)]">
            {t("noResults")}
          </p>
        ) : (
          filteredCategories.map((category) => (
            <CategorySection
              key={category.id}
              category={category}
              currency={restaurant.currency}
              canOrder={canOrder}
              quantityByItem={quantityByItem}
              onAdd={addItem}
              onChoose={setOptionsItem}
              onWatch={setVideoItem}
              t={t}
            />
          ))
        )}
      </main>

      <MenuFooter
        isDemo={isDemo}
        t={t}
        review={
          restaurant.googleReviewUrl && restaurant.id && restaurant.status === "published"
            ? { url: restaurant.googleReviewUrl, restaurantId: restaurant.id }
            : undefined
        }
      />

      {optionsItem ? (
        <ItemOptionsSheet
          item={optionsItem}
          currency={restaurant.currency}
          onClose={closeOptions}
          t={t}
          onConfirm={(variantId, addonIds) => {
            addItem(optionsItem.id, variantId, addonIds);
            setOptionsItem(null);
          }}
        />
      ) : null}

      <WhatsAppButton
        number={restaurant.whatsapp}
        restaurantName={restaurant.name}
        tables={restaurant.tables}
        raised={canOrder && selectionCount > 0}
        isDemo={isDemo}
        t={t}
      />

      {videoItem ? (
        <DishVideoSheet item={videoItem} onClose={closeVideo} t={t} />
      ) : null}

      {canOrder ? (
        <SelectionBar
          restaurant={restaurant}
          count={selectionCount}
          total={selectionTotal}
          currency={restaurant.currency}
          lines={selectionLines}
          isOpen={isSelectionOpen}
          onOpenChange={setIsSelectionOpen}
          onClear={clearSelection}
          onIncrement={incrementLine}
          onDecrement={decrementLine}
          t={t}
          localizeLine={localizeLine}
        />
      ) : null}
    </div>
  );
}
