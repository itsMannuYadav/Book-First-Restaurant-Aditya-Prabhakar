"use client";

import { useCallback, useContext } from "react";
import { RestaurantContext } from "@/features/restaurant/components/restaurant-provider";
import {
  updateRestaurant,
  updateRestaurantAutoThemes,
  updateRestaurantLogo,
  updateRestaurantMenuView,
  updateRestaurantTheme,
} from "@/lib/supabase/restaurants";
import type { MenuThemeId, MenuViewId } from "@/types";
import type { AutoThemes, OccasionId } from "@/lib/menu/occasions";
import type { RestaurantInput } from "@/lib/validators/forms";

/**
 * The restaurant this screen works on: the branch chosen on this device, or
 * the one in `only` when a page is about a record of a particular branch.
 * Loaded once, by `RestaurantProvider`.
 */
export function useOwnerRestaurant(only?: string | null) {
  const context = useContext(RestaurantContext);
  if (!context) throw new Error("useOwnerRestaurant needs RestaurantProvider");
  const { branches, chosen, loading, error, refresh, patch } = context;
  const wanted = only ?? chosen;
  const restaurant = branches.find((branch) => branch.id === wanted) ?? (only ? null : (branches[0] ?? null));

  const save = useCallback(
    async (input: RestaurantInput) => {
      if (!restaurant) return;
      await updateRestaurant(restaurant.id, input);
      await refresh();
    },
    [restaurant, refresh],
  );

  const saveTheme = useCallback(
    async (theme: MenuThemeId) => {
      if (!restaurant) return;
      await updateRestaurantTheme(restaurant.id, theme);
      patch(restaurant.id, { theme });
    },
    [restaurant, patch],
  );

  const saveMenuView = useCallback(
    async (menuView: MenuViewId) => {
      if (!restaurant) return;
      await updateRestaurantMenuView(restaurant.id, menuView);
      patch(restaurant.id, { menuView });
    },
    [restaurant, patch],
  );

  const saveAutoThemes = useCallback(
    async (autoThemes: AutoThemes, mutedOccasions: OccasionId[]) => {
      if (!restaurant) return;
      await updateRestaurantAutoThemes(restaurant.id, autoThemes, mutedOccasions);
      patch(restaurant.id, { autoThemes, mutedOccasions });
    },
    [restaurant, patch],
  );

  const saveLogo = useCallback(
    async (logoUrl: string) => {
      if (!restaurant) return;
      await updateRestaurantLogo(restaurant.id, logoUrl);
      // Update logo only — don’t bump updatedAt or the form remounts mid-edit.
      patch(restaurant.id, { logoUrl: logoUrl || undefined });
    },
    [restaurant, patch],
  );

  return {
    restaurant,
    branches,
    /** Only the first load; saves refresh in place. */
    loading,
    error,
    refresh,
    save,
    saveTheme,
    saveMenuView,
    saveAutoThemes,
    saveLogo,
  };
}
