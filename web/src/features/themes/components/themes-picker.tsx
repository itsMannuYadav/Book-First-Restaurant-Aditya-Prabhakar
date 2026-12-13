"use client";

import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { MENU_THEMES } from "@/constants/menu-themes";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { getErrorMessage } from "@/lib/supabase/errors";
import type { MenuThemeId } from "@/types";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/owner";

export function ThemesPicker() {
  const { restaurant, loading, saveTheme } = useOwnerRestaurant();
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
    </div>
  );
}
