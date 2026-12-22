"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, LayoutList, Printer, Rows3 } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { MenuPreview } from "@/components/shared/menu-preview";
import { toPreviewDishes } from "@/lib/menu/preview";
import { usePlatform } from "@/lib/platform/use-platform";
import { listMenuItems } from "@/lib/supabase/menu-items";
import { MENU_THEMES } from "@/constants/menu-themes";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { getErrorMessage } from "@/lib/supabase/errors";
import type { MenuItemRecord, MenuThemeId, MenuViewId } from "@/types";
import { AutoThemesCard } from "@/features/themes/components/auto-themes-card";
import { ROUTES } from "@/constants/routes";
import { NextStepCard } from "@/features/dashboard/components/next-step";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";

export function ThemesPicker() {
  const { restaurant, loading, saveTheme, saveMenuView, saveAutoThemes } = useOwnerRestaurant();
  const [viewPending, setViewPending] = useState<MenuViewId | null>(null);
  const [themePending, setThemePending] = useState<MenuThemeId | null>(null);
  const [items, setItems] = useState<MenuItemRecord[]>([]);
  const platform = usePlatform();
  const restaurantId = restaurant?.id;
  const current = themePending ?? restaurant?.theme;

  useEffect(() => {
    if (!restaurantId) return;
    let cancelled = false;
    listMenuItems(restaurantId)
      .then((items) => {
        if (!cancelled) setItems(items);
      })
      .catch(() => {
        // The themes can still be picked without dishes in the preview.
      });
    return () => {
      cancelled = true;
    };
  }, [restaurantId]);

  if (loading || !restaurant) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  async function onPickTheme(theme: MenuThemeId) {
    if (!restaurant || theme === restaurant.theme || themePending) return;
    setThemePending(theme);
    try {
      await saveTheme(theme);
      toast.success(t("Theme saved"));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setThemePending(null);
    }
  }

  async function onPickView(view: MenuViewId) {
    if (!restaurant || view === restaurant.menuView || viewPending) return;
    setViewPending(view);
    try {
      await saveMenuView(view);
      toast.success(t("Saved. Guests now open the {view} first.", {
        view: view === "compact" ? t("one-page menu") : t("full menu"),
      }));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setViewPending(null);
    }
  }

  const VIEW_OPTIONS: Array<{
    id: MenuViewId;
    title: string;
    body: string;
    Icon: typeof Rows3;
  }> = [
    {
      id: "full",
      title: t("Full menu"),
      body: t("Dish cards with photos, descriptions and videos."),
      Icon: Rows3,
    },
    {
      id: "compact",
      title: t("One-page menu"),
      body: t("Just names and prices in a short list. Quick to scan, good for regulars."),
      Icon: LayoutList,
    },
  ];

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={t("Themes")}
        description={t("Tap a look to use it. Your menu changes straight away.")}
      />

      <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 sm:mt-8 sm:gap-x-5 lg:grid-cols-4">
        {MENU_THEMES.map((theme) => {
          const active = current === theme.id;
          return (
            <button
              key={theme.id}
              type="button"
              onClick={() => void onPickTheme(theme.id)}
              aria-pressed={active}
              className="group rounded-[2rem] text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              <MenuPreview
                theme={theme.id}
                name={restaurant.name}
                tagline={restaurant.tagline}
                logoUrl={restaurant.logoUrl}
                currency={restaurant.currency}
                dishes={toPreviewDishes(items, platform)}
                className={cn(
                  "h-72 outline-offset-3",
                  active ? "outline-3 outline-primary" : "group-hover:outline-2 group-hover:outline-foreground/20",
                )}
              />
              <span className="mt-3.5 flex items-center gap-1.5 px-1 font-semibold text-foreground">
                {active ? <Check className="size-4 text-primary" strokeWidth={3} aria-hidden /> : null}
                {t(theme.label)}
              </span>
              <span className="mt-0.5 block px-1 text-xs text-muted-foreground">
                {theme.id === "dark" && t("Gold accents on deep charcoal.")}
                {theme.id === "rustic" && t("Warm wood tones and cream surfaces.")}
                {theme.id === "minimal" && t("Clean white with crisp navy accents.")}
                {theme.id === "savan" && t("Lush green tones, rain & leaves.")}
              </span>
            </button>
          );
        })}
      </div>

      <section className="mt-12 border-t border-border pt-8" aria-labelledby="menu-view-title">
        <h2
          id="menu-view-title"
          className="font-heading text-2xl font-bold tracking-tight text-foreground"
        >
          {t("Menu view")}
        </h2>
        <p className="mt-1.5 max-w-2xl text-muted-foreground">
          {t("Choose which view guests see first. They can switch between the two anytime.")}
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 sm:gap-4">
          {VIEW_OPTIONS.map(({ id, title, body, Icon }) => {
            const active = restaurant.menuView === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                disabled={viewPending !== null}
                onClick={() => void onPickView(id)}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-4 text-left transition-all active:scale-[0.99] disabled:opacity-70 sm:p-5",
                  active
                    ? "border-primary bg-white shadow-md ring-2 ring-primary/15"
                    : "border-border bg-card hover:border-foreground/25",
                )}
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-foreground">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-[15px] font-semibold text-foreground sm:text-base">
                    {title}
                    {active ? (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
                        {t("Opens first")}
                      </span>
                    ) : viewPending === id ? (
                      <span className="text-xs font-normal text-muted-foreground">{t("Saving…")}</span>
                    ) : null}
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">{body}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-muted p-4">
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">
            {t("Need a paper menu? Print the one-page menu. It always matches your latest dishes and prices.")}
          </p>
          <a
            href={`${ROUTES.publicMenu(restaurant.slug)}?view=compact&print=1`}
            target="_blank"
            rel="noreferrer"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "gap-2 border-border bg-white pointer-coarse:h-11",
            )}
          >
            <Printer className="size-4" aria-hidden />
            {t("Print one-page menu")}
          </a>
        </div>
      </section>

      <AutoThemesCard
        restaurant={restaurant}
        onSave={saveAutoThemes}
      />

      <NextStepCard
        current={ROUTES.themes}
        hint={t("Print it for your tables so guests can open the menu.")}
        className="mt-10"
      />
    </div>
  );
}
