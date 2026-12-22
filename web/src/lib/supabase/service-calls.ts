import { requireSupabase } from "@/lib/supabase/require";
import { subscribeRestaurantTable, type Unsubscribe } from "@/lib/supabase/realtime";
import { fromRow, isoOrEmpty, throwIfError } from "@/lib/supabase/rows";
import { nowIso } from "@/lib/utils/string";
import type { ServiceCall, ServiceCallKind } from "@/types";

export async function listOpenCalls(restaurantId: string): Promise<ServiceCall[]> {
  const { data, error } = await requireSupabase()
    .from("service_calls")
    .select("id, table_id, table_label, kind, created_at")
    .eq("restaurant_id", restaurantId)
    .is("done_at", null)
    .order("created_at", { ascending: true })
    .limit(100);
  throwIfError(error);
  return (data ?? []).map((row) => {
    const call = fromRow(row);
    return {
      id: String(call.id),
      tableId: String(call.tableId),
      tableLabel: String(call.tableLabel),
      kind: call.kind as ServiceCallKind,
      createdAt: isoOrEmpty(call.createdAt),
    };
  });
}

/** Quietly shows nothing if it can't load: orders matter more than calls. */
export function subscribeServiceCalls(restaurantId: string, onCalls: (calls: ServiceCall[]) => void): Unsubscribe {
  return subscribeRestaurantTable({
    table: "service_calls",
    restaurantId,
    load: () => listOpenCalls(restaurantId),
    onRows: onCalls,
    errorText: "Failed to load calls",
  });
}

export async function finishServiceCall(id: string): Promise<void> {
  const { error } = await requireSupabase().from("service_calls").update({ done_at: nowIso() }).eq("id", id);
  throwIfError(error);
}
