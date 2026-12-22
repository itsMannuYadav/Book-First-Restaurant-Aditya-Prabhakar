"use client";

import { useEffect, useState } from "react";
import { useOwnerRestaurant } from "@/features/restaurant/hooks/use-owner-restaurant";
import { subscribeBillTotals, subscribeOwnerBills, type BillFilter } from "@/lib/supabase/bills";
import type { Bill } from "@/types";

/** The newest bills that match the filter, live. `more` means older ones are left out. */
export function useBills({ status, from, to, search }: BillFilter, limit: number) {
  const { restaurant, loading: restaurantLoading } = useOwnerRestaurant();
  const id = restaurant?.id;
  const want = [id, status, from, to, search].join("|");
  // Kept while "Show older bills" loads, so the list doesn't jump away.
  const [loaded, setLoaded] = useState<{ want: string; limit: number; bills: Bill[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    return subscribeOwnerBills(
      id,
      { status, from, to, search },
      limit,
      (bills) => {
        setLoaded({ want, limit, bills });
        setError(null);
      },
      setError,
    );
  }, [id, status, from, to, search, limit, want]);

  const current = loaded?.want === want ? loaded : null;
  return {
    restaurant,
    restaurantLoading,
    bills: current?.bills.slice(0, current.limit) ?? [],
    more: current ? current.bills.length > current.limit : false,
    loading: !current && !error,
    loadingMore: Boolean(current && current.limit < limit),
    error,
  };
}

/** Bills behind the totals: this month's, and all that aren't paid or finished. */
export function useBillTotals(restaurantId: string | undefined): Bill[] | null {
  const [loaded, setLoaded] = useState<{ id: string; bills: Bill[] } | null>(null);
  useEffect(() => {
    if (!restaurantId) return;
    return subscribeBillTotals(restaurantId, (bills) => setLoaded({ id: restaurantId, bills }));
  }, [restaurantId]);
  return loaded && loaded.id === restaurantId ? loaded.bills : null;
}
