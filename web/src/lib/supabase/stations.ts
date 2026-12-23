import type { Station } from "@/features/orders/lib/kitchen";
import { requireSupabase } from "@/lib/supabase/require";
import { throwIfError } from "@/lib/supabase/rows";
import { nowIso } from "@/lib/utils/string";

const NOT_RUN = new Set(["42P01", "42703", "PGRST205", "PGRST204"]);

/** Null until the SQL file has been run: the feature stays hidden. */
export async function getStations(restaurantId: string): Promise<Station[] | null> {
  const { data, error } = await requireSupabase().from("kitchen_stations").select("stations").eq("restaurant_id", restaurantId).maybeSingle();
  if (error?.code && NOT_RUN.has(error.code)) return null;
  throwIfError(error);
  return (data?.stations as Station[] | undefined) ?? [];
}

export async function saveStations(restaurantId: string, stations: Station[]): Promise<void> {
  const { error } = await requireSupabase().from("kitchen_stations").upsert({ restaurant_id: restaurantId, stations, updated_at: nowIso() });
  throwIfError(error);
}
