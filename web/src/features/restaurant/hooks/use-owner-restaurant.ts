"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { loadWithCopy } from "@/lib/offline/cached";
import {
  createRestaurant,
  getRestaurantById,
  getRestaurantByOwnerId,
  normalizeRestaurantSlug,
  updateRestaurant,
  updateRestaurantAutoThemes,
  updateRestaurantLogo,
  updateRestaurantMenuView,
  updateRestaurantTheme,
} from "@/lib/supabase/restaurants";
import type { Restaurant } from "@/types";
import type { MenuThemeId, MenuViewId } from "@/types";
import type { AutoThemes, OccasionId } from "@/lib/menu/occasions";
import type { RestaurantInput } from "@/lib/validators/forms";

export function useOwnerRestaurant() {
  const { user, isAdmin, hasModule, staff } = useAuth();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Whose restaurant is loaded, so a new sign-in never sees the last one. */
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const shownFor = useRef<string | null>(null);
  const signedInOwner = user && !isAdmin ? user.uid : null;

  const refresh = useCallback(async () => {
    if (!user || isAdmin) return;
    const load = async (): Promise<Restaurant | null> => {
      // Staff work at their owner's restaurant and never create one.
      if (user.staff) {
        return staff ? getRestaurantById(staff.restaurantId) : null;
      }
      const existing = await getRestaurantByOwnerId(user.uid);
      if (existing) return normalizeRestaurantSlug(existing);
      return createRestaurant({
        ownerId: user.uid,
        name: user.displayName || "My Restaurant",
        approvalStatus: "pending",
        menuPublicEnabled: hasModule("menu"),
      });
    };
    try {
      const show = (next: Restaurant | null) => {
        setRestaurant(next);
        setError(null);
        shownFor.current = user.uid;
      };
      // Only the first load may show this device's copy: after a save it is old.
      await loadWithCopy(`restaurant:${user.uid}`, load, show, { freshOnly: shownFor.current === user.uid });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load restaurant");
    } finally {
      setLoadedFor(user.uid);
    }
  }, [user, isAdmin, hasModule, staff]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is set after the load
    void refresh();
  }, [refresh]);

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
      await refresh();
    },
    [restaurant, refresh],
  );

  const saveMenuView = useCallback(
    async (menuView: MenuViewId) => {
      if (!restaurant) return;
      await updateRestaurantMenuView(restaurant.id, menuView);
      await refresh();
    },
    [restaurant, refresh],
  );

  const saveAutoThemes = useCallback(
    async (autoThemes: AutoThemes, mutedOccasions: OccasionId[]) => {
      if (!restaurant) return;
      await updateRestaurantAutoThemes(restaurant.id, autoThemes, mutedOccasions);
      setRestaurant((prev) => (prev ? { ...prev, autoThemes, mutedOccasions } : prev));
    },
    [restaurant],
  );

  const saveLogo = useCallback(
    async (logoUrl: string) => {
      if (!restaurant) return;
      await updateRestaurantLogo(restaurant.id, logoUrl);
      // Update logo only — don’t bump updatedAt or the form remounts mid-edit.
      setRestaurant((prev) =>
        prev ? { ...prev, logoUrl: logoUrl || undefined } : prev,
      );
    },
    [restaurant],
  );

  const current = signedInOwner !== null && loadedFor === signedInOwner;
  return {
    restaurant: current ? restaurant : null,
    // Only the first load for this account shows as loading; saves refresh in place.
    loading: signedInOwner !== null && loadedFor !== signedInOwner,
    error: current ? error : null,
    refresh,
    save,
    saveTheme,
    saveMenuView,
    saveAutoThemes,
    saveLogo,
  };
}
