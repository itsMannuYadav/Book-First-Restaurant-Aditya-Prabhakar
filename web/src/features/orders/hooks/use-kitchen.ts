"use client";

import { useCallback, useEffect, useState } from "react";
import { makeKitchen, type Kitchen, type Station } from "@/features/orders/lib/kitchen";
import { loadWithCopy } from "@/lib/offline/cached";
import { listMenuItems } from "@/lib/supabase/menu-items";
import { getStations } from "@/lib/supabase/stations";

type Loaded = { stations: Station[] | null; dishes: { id: string; categoryId: string }[] };

async function load(restaurantId: string): Promise<Loaded> {
  const stations = await getStations(restaurantId);
  // Most kitchens have none: don't load the menu for nothing.
  const dishes = stations?.length ? (await listMenuItems(restaurantId)).map(({ id, categoryId }) => ({ id, categoryId })) : [];
  return { stations, dishes };
}
const kitchenOf = ({ stations, dishes }: Loaded) => stations && makeKitchen(stations, dishes);
export const loadKitchen = async (restaurantId: string) => kitchenOf(await load(restaurantId));

/** The stations of this kitchen. Null while loading, and where the SQL file wasn't run. */
export function useKitchen(restaurantId: string | undefined): { kitchen: Kitchen | null; reload: () => void } {
  const [kitchen, setKitchen] = useState<Kitchen | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!restaurantId) return;
    let stopped = false;
    loadWithCopy<Loaded>(`kitchen:${restaurantId}`, () => load(restaurantId), (next) => setKitchen(kitchenOf(next)), { stale: () => stopped }).catch(() => {});
    return () => {
      stopped = true;
    };
  }, [restaurantId, version]);
  return { kitchen, reload: useCallback(() => setVersion((v) => v + 1), []) };
}
