import { requireSupabase } from "@/lib/supabase/require";

export type Unsubscribe = () => void;

/**
 * Live list for one restaurant: loads the rows, then reloads whenever any
 * row for that restaurant changes (Supabase Realtime, RLS-filtered).
 * Reloads are coalesced so a burst of changes costs one query.
 */
export function subscribeRestaurantTable<T>(input: {
  table: "orders" | "bills" | "service_calls" | "bookings";
  restaurantId: string;
  load: () => Promise<T[]>;
  onRows: (rows: T[]) => void;
  onError?: (message: string) => void;
  errorText: string;
}): Unsubscribe {
  const supabase = requireSupabase();
  let closed = false;
  let running = false;
  let queued = false;

  const reload = async () => {
    if (closed) return;
    if (running) {
      queued = true;
      return;
    }
    running = true;
    try {
      const rows = await input.load();
      if (!closed) input.onRows(rows);
    } catch (err) {
      if (!closed) {
        input.onError?.(err instanceof Error ? err.message : input.errorText);
      }
    } finally {
      running = false;
      if (queued && !closed) {
        queued = false;
        void reload();
      }
    }
  };

  const channel = supabase
    .channel(`${input.table}:${input.restaurantId}:${crypto.randomUUID()}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: input.table,
        filter: `restaurant_id=eq.${input.restaurantId}`,
      },
      () => void reload(),
    )
    .subscribe((status) => {
      // Reload after (re)connecting so nothing missed while offline is lost.
      if (status === "SUBSCRIBED") void reload();
    });

  void reload();

  // Safety net if the realtime socket is blocked (corporate Wi-Fi, etc.).
  const poll = setInterval(() => void reload(), 30_000);

  return () => {
    closed = true;
    clearInterval(poll);
    void supabase.removeChannel(channel);
  };
}
