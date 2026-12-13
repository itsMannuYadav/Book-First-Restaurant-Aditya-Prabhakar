"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/features/auth/hooks/use-auth";
import {
  createRestaurant,
  getRestaurantById,
  getRestaurantByOwnerId,
  normalizeRestaurantSlug,
  updateRestaurant,
  updateRestaurantLogo,
  updateRestaurantTheme,
} from "@/lib/supabase/restaurants";
import type { Restaurant } from "@/types";
import type { MenuThemeId } from "@/types";
import type { RestaurantInput } from "@/lib/validators/forms";

export function useOwnerRestaurant() {
  const { user, isAdmin, hasModule, staff } = useAuth();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user || isAdmin) {
      setRestaurant(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      // Staff work at their owner's restaurant and never create one.
      if (user.staff) {
        setRestaurant(staff ? await getRestaurantById(staff.restaurantId) : null);
        return;
      }
      let next = await getRestaurantByOwnerId(user.uid);
      if (!next) {
        next = await createRestaurant({
          ownerId: user.uid,
          name: user.displayName || "My Restaurant",
          approvalStatus: "pending",
          menuPublicEnabled: hasModule("menu"),
        });
      } else {
        next = await normalizeRestaurantSlug(next);
      }
      setRestaurant(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load restaurant");
    } finally {
      setLoading(false);
    }
  }, [user, isAdmin, hasModule, staff]);

  useEffect(() => {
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

  return {
    restaurant,
    loading,
    error,
    refresh,
    save,
    saveTheme,
    saveLogo,
  };
}
