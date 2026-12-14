"use client";

import { useState } from "react";
import { toast } from "sonner";
import { LayoutList, Printer, Rows3 } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { MENU_THEMES } from "@/constants/menu-themes";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { getErrorMessage } from "@/lib/supabase/errors";
import type { MenuThemeId, MenuViewId } from "@/types";
import { ROUTES } from "@/constants/routes";
import { NextStepCard } from "@/features/dashboard/components/next-step";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";

export function ThemesPicker() {
  const { restaurant, loading, saveTheme, saveMenuView } = useOwnerRestaurant();
  const [viewPending, setViewPending] = useState<MenuViewId | null>(null);
  const [pending, setPending] = useState(false);
  const [selected, setSelected] = useState<MenuThemeId | null>(null);

  const current = selected ?? restaurant?.theme ?? "dark";

  if (loading || !restaurant) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  async function onSave() {
    setPending(true);
    try {
      await saveTheme(current);
      toast.success(t("Theme saved"));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPending(false);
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
        eyebrow={t("Appearance")}
        title={t("Themes")}
        description={t("Choose how your public menu looks to guests.")}
      />

      <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-8 sm:gap-4 lg:grid-cols-4">
        {MENU_THEMES.map((theme) => (
          <button
            key={theme.id}
            type="button"
            onClick={() => setSelected(theme.id)}
            aria-pressed={current === theme.id}
            className={cn(
              "rounded-2xl border p-3.5 text-left transition-all hover:-translate-y-0.5 active:scale-[0.98] sm:rounded-3xl sm:p-5",
              current === theme.id
                ? "border-[#14110e] bg-white shadow-md ring-2 ring-[#14110e]/10"
                : "border-[#14110e]/10 bg-white/70 hover:border-[#14110e]/25",
            )}
          >
            <div
              className={cn(
                "mb-3 h-14 rounded-xl sm:mb-4 sm:h-16 sm:rounded-2xl",
                theme.id === "dark" &&
                  "bg-gradient-to-br from-[#0b0b0d] to-[#2a2418]",
                theme.id === "rustic" &&
                  "bg-gradient-to-br from-[#7a3e22] to-[#f5ede0]",
                theme.id === "minimal" &&
                  "bg-gradient-to-br from-[#e2e8f0] to-[#0f172a]",
                theme.id === "savan" &&
                  "bg-gradient-to-br from-[#062316] via-[#15803d] to-[#86efac]",
              )}
            />
            <p className="text-[15px] font-semibold text-[#14110e] sm:text-base">{t(theme.label)}</p>
            <p className="mt-0.5 text-xs text-[#7a7164] sm:mt-1 sm:text-sm">
              {theme.id === "dark" && t("Gold accents on deep charcoal.")}
              {theme.id === "rustic" && t("Warm wood tones and cream surfaces.")}
              {theme.id === "minimal" && t("Clean white with crisp navy accents.")}
              {theme.id === "savan" && t("Lush green tones, rain & leaves.")}
            </p>
          </button>
        ))}
      </div>

      <button
        type="button"
        className={cn(
          buttonVariants({ size: "lg" }),
          "mt-8 bg-[#14110e] text-[#f4efe6] hover:bg-[#2a241c]",
        )}
        disabled={pending}
        onClick={() => void onSave()}
      >
        {pending ? t("Saving…") : t("Save theme")}
      </button>

      <section className="mt-12 border-t border-[#14110e]/8 pt-8" aria-labelledby="menu-view-title">
        <h2
          id="menu-view-title"
          className="font-[family-name:var(--font-serif-display)] text-2xl font-bold tracking-tight text-[#14110e]"
        >
          {t("Menu view")}
        </h2>
        <p className="mt-1.5 max-w-2xl text-[#7a7164]">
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
                    ? "border-[#14110e] bg-white shadow-md ring-2 ring-[#14110e]/10"
                    : "border-[#14110e]/10 bg-white/70 hover:border-[#14110e]/25",
                )}
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f3efe7] text-[#14110e]">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-[15px] font-semibold text-[#14110e] sm:text-base">
                    {title}
                    {active ? (
                      <span className="rounded-full bg-[#14110e] px-2 py-0.5 text-[11px] font-semibold text-[#f4efe6]">
                        {t("Opens first")}
                      </span>
                    ) : viewPending === id ? (
                      <span className="text-xs font-normal text-[#7a7164]">{t("Saving…")}</span>
                    ) : null}
                  </span>
                  <span className="mt-1 block text-sm text-[#7a7164]">{body}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-[#f8f5ef] p-4">
          <p className="min-w-0 flex-1 text-sm text-[#7a7164]">
            {t("Need a paper menu? Print the one-page menu. It always matches your latest dishes and prices.")}
          </p>
          <a
            href={`${ROUTES.publicMenu(restaurant.slug)}?view=compact&print=1`}
            target="_blank"
            rel="noreferrer"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "gap-2 border-[#14110e]/12 bg-white pointer-coarse:h-11",
            )}
          >
            <Printer className="size-4" aria-hidden />
            {t("Print one-page menu")}
          </a>
        </div>
      </section>

      <NextStepCard
        current={ROUTES.themes}
        hint={t("Print it for your tables so guests can open the menu.")}
        className="mt-10"
      />
    </div>
  );
}
