"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MenuItem, MenuThemeId, PublicMenuData } from "@/types";

const LIGHT_THEMES = new Set<MenuThemeId>(["minimal", "rustic"]);
const MODE_KEY = "df:menu-mode";
import { usePublicMenu } from "@/features/menu-public/hooks/use-public-menu";
import { useMenuLanguage } from "@/features/menu-public/hooks/use-menu-language";
import { useTableMenu } from "@/features/menu-public/hooks/use-table-menu";
import { getTranslator } from "@/lib/i18n/ui-strings";
import { useTrackMenuView } from "@/features/menu-public/hooks/use-track-menu-view";
import { MenuTopBar } from "@/features/menu-public/components/menu-top-bar";
import { MenuHero } from "@/features/menu-public/components/menu-hero";
import { DietFilterPills } from "@/features/menu-public/components/diet-filter-pills";
import { CategoryNav } from "@/features/menu-public/components/category-nav";
import { CategorySection } from "@/features/menu-public/components/category-section";
import { SelectionBar } from "@/features/menu-public/components/selection-bar";
import { createOrderLineLocalizer } from "@/features/menu-public/lib/order-copy";
import { FallingPieces, OccasionGarland } from "@/features/menu-public/components/occasion-decor";
import { useOccasion } from "@/features/menu-public/hooks/use-occasion";
import { isLibraryPhoto } from "@/lib/menu/image-url";
import { occasionGreeting } from "@/lib/menu/occasions";
import { SavanOverlay } from "@/features/menu-public/components/savan-overlay";
import { MenuFooter } from "@/features/menu-public/components/menu-footer";
import { CallStaff } from "@/features/menu-public/components/call-staff";
import { WhatsAppButton } from "@/features/menu-public/components/whatsapp-button";
import { MenuViewToggle } from "@/features/menu-public/components/menu-view-toggle";
import { CompactMenu } from "@/features/menu-public/components/compact-menu";
import { DishSheet } from "@/features/menu-public/components/dish-sheet";
import { CafeAromaLogo } from "@/features/menu-public/components/cafe-aroma-logo";
import { SadDish } from "@/features/menu-public/components/sad-dish";
import { flyToBasket } from "@/features/menu-public/lib/fly-to-basket";
import type { SelectionLine } from "@/features/menu-public/hooks/use-public-menu";
import { areasOf, extraOf } from "@/lib/menu/areas";
import { lineKey } from "@/lib/menu/choices";
import { menuSounds } from "@/lib/sounds/menu-sounds";
import { useTouchSounds } from "@/lib/sounds/use-touch-sounds";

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
  const { menu, table, setTableId } = useTableMenu(sourceMenu, lang);
  const t = useMemo(() => getTranslator(lang), [lang]);
  const localizeLine = useMemo(
    () => createOrderLineLocalizer(menu.categories),
    [menu.categories],
  );

  const {
    theme,
    setTheme,
    view,
    setView,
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
    restoreLines,
    isSelectionOpen,
    setIsSelectionOpen,
  } = usePublicMenu(menu);

  /** The dish that is open big, kept by id so it follows the language. */
  const [openDish, setOpenDish] = useState<{ id: string; watch: boolean } | null>(null);
  const showDish = useCallback((item: MenuItem) => setOpenDish({ id: item.id, watch: false }), []);
  const watchDish = useCallback((item: MenuItem) => setOpenDish({ id: item.id, watch: true }), []);
  const shownDishes = useMemo(() => filteredCategories.flatMap((c) => c.items), [filteredCategories]);
  const openIndex = openDish ? shownDishes.findIndex((i) => i.id === openDish.id) : -1;
  const openItem = openDish
    ? menu.categories.flatMap((c) => c.items).find((i) => i.id === openDish.id)
    : undefined;

  // Every change to the basket is seen and heard: dishes fly in with a happy
  // sound, and cry a little when they are taken out.
  const tapped = useRef<DOMRect | null>(null);
  const [removed, setRemoved] = useState<{ id: number; lines: SelectionLine[]; back: boolean } | null>(null);
  useTouchSounds();
  const forgetRemoved = useCallback(() => setRemoved(null), []);

  function handleAdd(itemId: string, variantId?: string, addonIds?: string[]) {
    addItem(itemId, variantId, addonIds);
    menuSounds.add(selectionCount + 1);
    setRemoved(null);
    const category = menu.categories.find((c) => c.items.some((i) => i.id === itemId));
    const item = category?.items.find((i) => i.id === itemId);
    if (tapped.current) flyToBasket(tapped.current, { imageUrl: item?.imageUrl, icon: category?.icon });
  }

  function handleIncrement(key: string) {
    incrementLine(key);
    menuSounds.add(selectionCount + 1);
    setRemoved(null);
  }

  function handleDecrement(key: string) {
    const line = selectionLines.find((l) => l.key === key);
    if (!line) return;
    decrementLine(key);
    menuSounds.remove();
    setRemoved({ id: Date.now(), lines: [{ ...line, quantity: 1 }], back: false });
  }

  function handleClear() {
    if (selectionLines.length === 0) return;
    setRemoved({ id: Date.now(), lines: selectionLines, back: false });
    clearSelection();
    menuSounds.clear();
  }

  function putBack() {
    if (!removed || removed.back) return;
    restoreLines(removed.lines);
    menuSounds.restore();
    setRemoved({ ...removed, back: true });
  }

  const changeView = useCallback(
    (next: typeof view) => {
      setView(next);
      // Already scrolled into the list? Start the new view from its top.
      const main = document.getElementById("menu-main");
      if (main && main.getBoundingClientRect().top < 0) {
        main.scrollIntoView({ behavior: "auto", block: "start" });
      }
    },
    [setView],
  );

  // Owners can print the one-page menu: /m/slug?view=compact&print=1
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("print") !== "1") return;
    let cancelled = false;
    void document.fonts.ready.then(() => {
      window.setTimeout(() => {
        if (!cancelled) window.print();
      }, 500);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Light / dark switch: any dark theme flips to a light one and back. The
  // owner's own theme is used whenever it fits the mode the guest chose.
  const ownerTheme = sourceMenu.restaurant.theme;
  const isLight = LIGHT_THEMES.has(theme);
  const toggleLight = useCallback(() => {
    const next: MenuThemeId = isLight
      ? LIGHT_THEMES.has(ownerTheme)
        ? "dark"
        : ownerTheme
      : LIGHT_THEMES.has(ownerTheme)
        ? ownerTheme
        : "minimal";
    setTheme(next);
    try {
      window.localStorage.setItem(MODE_KEY, isLight ? "dark" : "light");
    } catch {
      // Storage blocked: the switch still works for this visit.
    }
  }, [isLight, ownerTheme, setTheme]);

  // Returning guests get the mode they picked last time.
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(MODE_KEY);
    } catch {
      return;
    }
    const ownerIsLight = LIGHT_THEMES.has(ownerTheme);
     
    if (saved === "light" && !ownerIsLight) setTheme("minimal");
    else if (saved === "dark" && ownerIsLight) setTheme("dark");
  }, [ownerTheme, setTheme]);

  const { restaurant } = menu;
  const { occasion, season } = useOccasion(sourceMenu.restaurant);
  useTrackMenuView(
    restaurant.id,
    !isDemo && restaurant.status === "published",
  );
  const canOrder = Boolean(restaurant.orderingEnabled);
  // Known table: whose prices these are. Unknown: where they are higher.
  const areaNotes = table
    ? extraOf(table) ? [t("areaPrices", { area: table.area! })] : []
    : areasOf(restaurant.tables ?? []).filter((area) => area.extra).map((area) => t("areaMore", { area: area.name, n: area.extra }));

  return (
    <div
      lang={lang}
      data-menu-theme={theme}
      data-menu-mode={isLight ? "light" : "dark"}
      data-occasion={occasion ?? undefined}
      data-season={season ?? undefined}
      data-menu-view={view}
      onClickCapture={(e) => {
        const button = (e.target as Element).closest?.("button");
        tapped.current = button ? button.getBoundingClientRect() : null;
      }}
      className={`menu-shell relative min-h-screen bg-[var(--menu-page)] text-[var(--menu-text)] transition-colors duration-350 overflow-clip ${canOrder ? "pb-36" : "pb-10"}`}
    >
      <div className="contents print:hidden">
        {occasion ? (
          <FallingPieces key={occasion} look={occasion} />
        ) : theme === "savan" ? (
          <SavanOverlay />
        ) : season ? (
          <FallingPieces key={season} look={season} />
        ) : null}
        <MenuTopBar
          theme={theme}
          onThemeChange={setTheme}
          showThemeSwitcher={isDemo}
          isLight={isLight}
          onToggleLight={toggleLight}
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
          logo={
            isDemo ? (
              <CafeAromaLogo className="mb-3.5 size-24 border-[3px] border-[var(--menu-border)] shadow-[0_8px_25px_rgba(0,0,0,0.4)]" />
            ) : undefined
          }
          coverUrl={restaurant.coverUrl}
          rating={restaurant.rating}
          timing={restaurant.timing}
          address={restaurant.address}
          greeting={occasion ? occasionGreeting(occasion, lang, sourceMenu.restaurant.address) : undefined}
          decoration={occasion ? <OccasionGarland occasion={occasion} /> : null}
        />

        <MenuViewToggle value={view} onChange={changeView} t={t} />
        {areaNotes.length ? (
          <p className="mx-auto mt-3 max-w-[900px] px-5 text-center text-sm text-[var(--menu-muted)]">{areaNotes.join(" · ")}</p>
        ) : null}
        <DietFilterPills value={dietFilter} onChange={setDietFilter} t={t} />
        {/* Re-mount per view so it watches the sections now on the page. */}
        <CategoryNav key={view} categories={filteredCategories} />
      </div>

      {/* Paper header for the printed one-page menu. */}
      <header className="hidden px-5 pt-2 pb-5 text-center print:block">
        <h1 className="menu-heading text-3xl font-bold">{restaurant.name}</h1>
        {restaurant.tagline ? <p className="mt-1 text-sm">{restaurant.tagline}</p> : null}
        {[restaurant.timing, restaurant.address].filter(Boolean).length ? (
          <p className="mt-1 text-xs">
            {[restaurant.timing, restaurant.address].filter(Boolean).join(" · ")}
          </p>
        ) : null}
      </header>

      <main
        id="menu-main"
        className="mx-auto mt-6 max-w-[900px] scroll-mt-[120px] px-5 print:mt-0 print:max-w-none"
      >
        {filteredCategories.length === 0 ? (
          <p className="px-5 py-10 text-center text-[1.05rem] text-[var(--menu-muted)]">
            {t("noResults")}
          </p>
        ) : view === "compact" ? (
          <CompactMenu
            categories={filteredCategories}
            currency={restaurant.currency}
            canOrder={canOrder}
            quantityByItem={quantityByItem}
            onAdd={handleAdd}
            onOpen={showDish}
            t={t}
          />
        ) : (
          filteredCategories.map((category) => (
            <CategorySection
              key={category.id}
              category={category}
              currency={restaurant.currency}
              canOrder={canOrder}
              quantityByItem={quantityByItem}
              onAdd={handleAdd}
              onRemove={(itemId) => handleDecrement(lineKey(itemId, undefined, []))}
              onOpen={showDish}
              onWatch={watchDish}
              t={t}
            />
          ))
        )}
      </main>

      <p className="hidden px-5 pt-4 text-center text-xs print:block">{t("printedMenu")}</p>

      <div className="contents print:hidden">
        <MenuFooter
          isDemo={isDemo}
          t={t}
          libraryPhotos={sourceMenu.categories.some((c) => c.items.some((i) => isLibraryPhoto(i.imageUrl)))}
          review={
            restaurant.googleReviewUrl && restaurant.id && restaurant.status === "published"
              ? { url: restaurant.googleReviewUrl, restaurantId: restaurant.id }
              : undefined
          }
        />

        {openDish && openItem ? (
          <DishSheet
            item={openItem}
            watch={openDish.watch}
            currency={restaurant.currency}
            canOrder={canOrder}
            quantity={quantityByItem[openItem.id] ?? 0}
            onAdd={(variantId, addonIds) => handleAdd(openItem.id, variantId, addonIds)}
            onIncrement={() => handleIncrement(lineKey(openItem.id, undefined, []))}
            onDecrement={() => handleDecrement(lineKey(openItem.id, undefined, []))}
            position={{ index: openIndex, count: shownDishes.length }}
            onStep={(dir) => {
              const next = shownDishes[(openIndex + dir + shownDishes.length) % shownDishes.length];
              setOpenDish({ id: next.id, watch: false });
            }}
            onClose={() => setOpenDish(null)}
            t={t}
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

        {canOrder ? (
          <CallStaff restaurant={restaurant} raised={selectionCount > 0} isDemo={isDemo} t={t} />
        ) : null}

        {removed ? (
          <SadDish
            key={removed.id}
            name={removed.lines.length === 1 ? removed.lines[0].item.name : undefined}
            happy={removed.back}
            onPutBack={putBack}
            onGone={forgetRemoved}
            t={t}
            className={isDemo && !isSelectionOpen ? "top-[7.5rem]" : isSelectionOpen ? "top-4" : undefined}
          />
        ) : null}

        {canOrder ? (
          <SelectionBar
            restaurant={restaurant}
            count={selectionCount}
            total={selectionTotal}
            currency={restaurant.currency}
            lines={selectionLines}
            isOpen={isSelectionOpen}
            tableId={table?.id ?? ""}
            onTableChange={setTableId}
            onOpenChange={setIsSelectionOpen}
            onOrdered={() => {
              clearSelection();
              setRemoved(null);
            }}
            onClear={handleClear}
            onIncrement={handleIncrement}
            onDecrement={handleDecrement}
            t={t}
            localizeLine={localizeLine}
          />
        ) : null}
      </div>
    </div>
  );
}
