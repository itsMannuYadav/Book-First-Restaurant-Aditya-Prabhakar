"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { BRANCH_CHANGED, chosenBranch } from "@/features/restaurant/lib/branch";
import { loadWithCopy } from "@/lib/offline/cached";
import {
  createRestaurant,
  getRestaurantById,
  listRestaurantsByOwnerId,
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

const NONE: Restaurant[] = [];

/**
 * The restaurant this screen works on: the branch chosen on this device, or
 * the one in `only` when a page is about a record of a particular branch.
 */
export function useOwnerRestaurant(only?: string | null) {
  const { user, isAdmin, hasModule, staff } = useAuth();
  /** Every branch of this owner, first one first. For staff only their own. */
  const [branches, setBranches] = useState<Restaurant[]>(NONE);
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Whose restaurant is loaded, so a new sign-in never sees the last one. */
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const shownFor = useRef<string | null>(null);
  const signedInOwner = user && !isAdmin ? user.uid : null;

  const refresh = useCallback(async () => {
    if (!user || isAdmin) return;
    const load = async (): Promise<Restaurant[]> => {
      // Staff work at their owner's restaurant and never create one.
      if (user.staff) {
        const own = staff ? await getRestaurantById(staff.restaurantId) : null;
        return own ? [own] : [];
      }
      const existing = await listRestaurantsByOwnerId(user.uid);
      if (existing.length) return Promise.all(existing.map(normalizeRestaurantSlug));
      return [
        await createRestaurant({
          ownerId: user.uid,
          name: user.displayName || "My Restaurant",
          approvalStatus: "pending",
          menuPublicEnabled: hasModule("menu"),
        }),
      ];
    };
    try {
      const show = (next: Restaurant[]) => {
        setBranches(next);
        setChosen(chosenBranch(user.uid));
        setError(null);
        shownFor.current = user.uid;
      };
      // Only the first load may show this device's copy: after a save it is old.
      await loadWithCopy(`restaurants:${user.uid}`, load, show, { freshOnly: shownFor.current === user.uid });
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

  const wanted = only ?? chosen;
  const restaurant = branches.find((branch) => branch.id === wanted) ?? (only ? null : (branches[0] ?? null));
  const patch = useCallback((id: string, change: Partial<Restaurant>) => {
    setBranches((now) => now.map((branch) => (branch.id === id ? { ...branch, ...change } : branch)));
  }, []);

  const save = useCallback(
    async (input: RestaurantInput) => {
      if (!restaurant) return;
      await updateRestaurant(restaurant.id, input);
      await refresh();
      window.dispatchEvent(new Event(BRANCH_CHANGED));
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

  const current = signedInOwner !== null && loadedFor === signedInOwner;
  return {
    restaurant: current ? restaurant : null,
    branches: current ? branches : NONE,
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
